import { Router } from 'express';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { requirePatient } from '../middleware.js';
import { patientPage, authPage, empty, chip, statusChip, icon, langToggle, rupees } from '../views/layout.js';
import { signingForm } from '../views/consent-sign.js';
import * as Consent from '../services/consent.js';
import * as B from '../services/billing.js';
import * as Teeth from '../services/teeth.js';
import * as Rx from '../services/prescriptions.js';
import { odontogramWidget } from '../views/odontogram.js';
import { documentPdf } from './app-clinical.js';
import { invoicePdf } from './app-billing.js';
import { createSession, destroySession, cookieOpts, rateLimit, hmac, safeEqual, signFileLink, PATIENT_COOKIE } from '../lib/auth.js';
import { sendOtp } from '../lib/whatsapp/index.js';
import { otp as makeOtp, id } from '../lib/ids.js';
import { normalizePhone, maskPhone } from '../lib/phone.js';
import { nowIso, addMs, showDateTime, showDate, showLocalDate, showDateYear, localDate } from '../lib/dates.js';
import { audit } from '../lib/audit.js';

export const router = Router();
const pActor = (req) => ({ actorType: 'patient', actorId: req.patientSession.phone });

const ptAuth = (opts) => authPage({ ...opts, bodyClass: 'patient-auth', head: '<link rel="stylesheet" href="/patient-css/patient.css?v=6">' });
const readLastPatient = (req) => { try { return req.cookies.sv_last_patient ? JSON.parse(req.cookies.sv_last_patient) : null; } catch { return null; } };

/* ---------- sign in with phone + one-time code ---------- */
router.get('/login', (req, res) => {
  if (req.patientSession) return res.redirect('/p');
  const last = req.query.switch ? null : readLastPatient(req);
  const prefill = typeof req.query.phone === 'string' ? req.query.phone : (last?.phone ? last.phone.slice(3) : '');
  res.send(ptAuth({
    title: req.t('Patient sign in'), lang: req.lang,
    body: html`<div class="panel stack"><h1>${req.t('Patient sign in')}</h1>
      ${last && prefill ? html`<p class="muted">${req.t('Welcome back, ')}<strong>${last.name.split(' ')[0]}</strong>. <a href="/p/login?switch=1">${req.t('Use a different number')}</a></p>`
        : html`<p class="muted">Enter the mobile number you gave your clinic. We send a 6-digit code on WhatsApp.</p>`}
      ${req.flash ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : ''}
      <form method="post" action="/p/login" class="stack"><div class="field"><label for="phone">${req.t('Mobile number')}</label><input id="phone" name="phone" value="${prefill}" inputmode="tel" autocomplete="tel" placeholder="98400 12345" required autofocus></div>
      <button class="btn primary block" type="submit" style="min-height:46px">${req.t('Send code')}</button></form></div>`
  }));
});

router.post('/login', async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  if (!phone) throw new D.UserError('Enter a valid 10-digit mobile number.');
  if (!rateLimit(`otp:${phone}`, 3, 15 * 60e3) || !rateLimit(`otpip:${req.ip}`, 12, 15 * 60e3)) throw new D.UserError('Too many codes requested. Wait a few minutes.', 429);
  const known = db.get('SELECT lang FROM patients WHERE phone = ? AND deleted_at IS NULL LIMIT 1', phone);
  let devCode = null;
  if (known) {
    const code = makeOtp();
    db.run('INSERT INTO patient_otps (phone, code_hash, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT(phone) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0',
      phone, hmac(`${phone}:${code}`), addMs(nowIso(), 10 * 60e3));
    await sendOtp(phone, code, known.lang).catch((e) => console.error('[otp] send failed', e.message));
    if (!config.isProd && config.whatsapp.provider === 'console') devCode = code;
  }
  // Same response whether or not the number is registered.
  if (devCode) res.flash(`Development only: your code is ${devCode}.`);
  res.redirect(`/p/verify?phone=${encodeURIComponent(phone)}`);
});

router.get('/verify', (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone) return res.redirect('/p/login');
  res.send(ptAuth({
    title: req.t('Enter your code'), lang: req.lang,
    body: html`<div class="panel stack"><h1>${req.t('Enter your code')}</h1><p class="muted">If ${maskPhone(phone)} is registered with a clinic, a code is on its way on WhatsApp.</p>
      ${req.flash ? html`<div class="flash ${req.flash.type === 'error' ? 'error' : ''}" role="status">${req.flash.msg}</div>` : ''}
      <form method="post" action="/p/verify" class="stack"><input type="hidden" name="phone" value="${phone}">
      <div class="field"><label for="code">${req.t('6-digit code')}</label><input id="code" name="code" class="otp-input" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></div>
      <button class="btn primary block" type="submit" style="min-height:46px">${req.t('Sign in')}</button></form><p class="small"><a href="/p/login">${req.t('Use a different number')}</a></p></div>`
  }));
});

router.post('/verify', (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const code = String(req.body.code || '').trim();
  const fail = () => { throw new D.UserError('That code is not right or has expired. Request a new one.', 401); };
  if (!phone || !/^\d{6}$/.test(code)) fail();
  if (!rateLimit(`verify:${req.ip}`, 20, 15 * 60e3)) throw new D.UserError('Too many attempts. Wait a few minutes.', 429);
  const row = db.get('SELECT * FROM patient_otps WHERE phone = ?', phone);
  if (!row || row.expires_at < nowIso() || row.attempts >= 5) fail();
  db.run('UPDATE patient_otps SET attempts = attempts + 1 WHERE phone = ?', phone);
  if (!safeEqual(row.code_hash, hmac(`${phone}:${code}`))) fail();
  db.run('DELETE FROM patient_otps WHERE phone = ?', phone);
  const first = db.get('SELECT name, clinic_id FROM patients WHERE phone = ? AND deleted_at IS NULL LIMIT 1', phone);
  if (!first) fail();
  const clinic = D.getClinic(first.clinic_id);
  const s = createSession({ kind: 'patient', phone, clinicId: first.clinic_id });
  res.cookie(PATIENT_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  res.cookie('sv_last_patient', JSON.stringify({ name: first.name, phone, clinicId: first.clinic_id, clinicName: clinic?.name || '' }), { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  audit({ clinicId: first.clinic_id, actorType: 'patient', actorId: phone, action: 'patient.login' });
  res.redirect('/p');
});

router.post('/logout', (req, res) => {
  destroySession(req.cookies[PATIENT_COOKIE]);
  res.clearCookie(PATIENT_COOKIE, { path: '/' });
  res.redirect('/');
});
router.post('/forget', (_req, res) => {
  res.clearCookie('sv_last_patient', { path: '/' });
  res.redirect('/');
});
router.get('/offline', (req, res) => res.send(ptAuth({ title: req.t('You are offline'), lang: req.lang, body: html`<div class="panel stack"><h1>${req.t('You are offline')}</h1><p class="muted">Pages you opened recently still work. Reconnect to see anything new.</p><a class="btn" href="/p">${req.t('Try again')}</a></div>` })));

/* ---------- consent signing on the patient's own phone: the one-time link is the credential ---------- */
const linkForm = (req) => {
  if (!rateLimit(`consent:${req.ip}`, 60, 15 * 60e3)) throw new D.UserError('Too many attempts. Wait a few minutes.', 429);
  const f = Consent.formByToken(req.params.token);
  if (!f) throw new D.UserError('This signing link has expired or was already used. Ask the clinic for a new one.', 404);
  return { f, clinic: D.getClinic(f.clinic_id) };
};
router.get('/consent/done', (req, res) => {
  const lang = req.query.lang === 'ta' ? 'ta' : 'en';
  res.send(ptAuth({ title: 'Signed', lang, body: html`<div class="panel stack"><h1>${Consent.CONSENT_WORDS[lang].done}</h1><p class="muted">Your signed copy is in your patient app under Records.</p><a class="btn" href="/p">Open patient app</a></div>` }));
});
router.get('/consent/:token', (req, res) => {
  const { f, clinic } = linkForm(req);
  res.set('Cache-Control', 'no-store');
  if (f.status !== 'pending') throw new D.UserError('This form is already closed.', 404);
  res.send(ptAuth({ title: f.title, lang: f.lang, wide: true, clinic, body: signingForm(clinic, f, `/p/consent/${req.params.token}`, req.flash) }));
});
router.post('/consent/:token', async (req, res) => {
  const { f, clinic } = linkForm(req);
  await Consent.signDigitally(clinic, f.id, req.body, 'digital_phone', { actor: { actorType: 'patient', actorId: f.phone } });
  res.redirect(`/p/consent/done?lang=${f.lang}`);
});

router.use(requirePatient);

/** A signed-in patient opens a pending form: issue a fresh link and go to it. */
router.post('/forms/:id/open', (req, res) => {
  const mine = req.family.map((p) => p.id);
  const clinic = D.getClinic(req.patientClinic.id);
  const f = Consent.getForm(clinic.id, req.params.id);
  if (!f || !mine.includes(f.patient_id) || f.status !== 'pending') throw new D.UserError('That form is not available.', 404);
  res.redirect(`/p/consent/${Consent.issueLink(clinic, f.id, { actor: pActor(req) })}`);
});
router.get('/documents/:id/pdf', async (req, res) => {
  const d = db.get('SELECT * FROM documents WHERE id = ? AND clinic_id = ? AND shared = 1 AND path IS NULL', req.params.id, req.patientClinic.id);
  if (!d || !req.family.some((p) => p.id === d.patient_id)) throw new D.UserError('Record not found.', 404);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="record.pdf"', 'Cache-Control': 'private, no-store' }).end(await documentPdf(D.getClinic(d.clinic_id), d));
});
router.get('/bills/:id/pdf', async (req, res) => {
  const i = B.getInvoice(req.patientClinic.id, req.params.id);
  if (!i || !req.family.some((p) => p.id === i.patient_id) || i.status === 'void') throw new D.UserError('Bill not found.', 404);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${i.number}.pdf"`, 'Cache-Control': 'private, no-store' }).end(await invoicePdf(D.getClinic(req.patientClinic.id), i));
});
router.get('/prescriptions/:id/pdf', async (req, res) => {
  const rx = Rx.getPrescription(req.patientClinic.id, req.params.id);
  if (!rx || !rx.shared || !req.family.some((p) => p.id === rx.patient_id)) throw new D.UserError('Prescription not found.', 404);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${rx.prescription_number}.pdf"`, 'Cache-Control': 'private, no-store' }).end(await Rx.prescriptionPdf(D.getClinic(req.patientClinic.id), rx));
});

router.post('/switch', (req, res) => {
  const c = req.patientClinics.find((x) => x.id === req.body.clinicId);
  if (c) db.run('UPDATE sessions SET clinic_id = ? WHERE id = ?', c.id, req.patientSession.id);
  res.redirect('/p');
});

/** The patient (or family member) being viewed. */
const who = (req) => req.family.find((f) => f.id === req.query.who) || req.family[0];
const whoParam = (req, p) => (req.family.length > 1 ? `?who=${encodeURIComponent(p.id)}` : '');
const whoSwitch = (req, p, base) => (req.family.length > 1
  ? html`<div class="pa-who-row" role="group" aria-label="Family member">${req.family.map((f) => html`<a class="pa-who-pill ${f.id === p.id ? 'active' : ''}" href="${base}?who=${f.id}">${f.name.split(' ')[0]}</a>`)}</div>` : '');
const ptAlerts = (req, clinic, p) => {
  const t = req.t;
  const wq = whoParam(req, p);
  const alerts = [];
  const forms = Consent.listForms(clinic.id, p.id).filter((f) => f.status === 'pending');
  if (forms.length) alerts.push({ href: `/p${wq}`, label: `${forms.length} ${t('Pending forms')}` });
  const next = db.get("SELECT starts_at FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at LIMIT 1", p.id, clinic.id, nowIso());
  if (next) alerts.push({ href: `/p/appointments${wq}`, label: `${t('Next visit')} · ${showDateTime(next.starts_at)}` });
  return alerts;
};

const fmtDoctor = (name) => (!name ? '' : /^dr\.?\s/i.test(name.trim()) ? name.trim() : `Dr. ${name.trim()}`);
const ptSketch = (kind) => {
  const s = {
    teeth: '<svg class="pa-bento-sketch" viewBox="0 0 72 54" fill="none" stroke="rgba(17,20,19,0.75)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 14c-4 0-6 4-6 9 0 6 3 10 4 16 .8 4 2 7 3.8 7s2.8-4 4.2-8c.8-1.5 3.2-1.5 4 0 1.4 4 2.4 8 4.2 8s3-3 3.8-7c1-6 4-10 4-16 0-5-2-9-6-9-3.2 0-5.4 1.8-8 1.8S19.2 14 16 14z" fill="rgba(255,255,255,0.45)"/><circle cx="48" cy="24" r="9" fill="rgba(255,255,255,0.55)"/><path d="M54.5 30.5L62 38M45 24h6M48 21v6"/><path d="M10 8l1.2 2.8L14 12l-2.8 1.2L10 16l-1.2-2.8L6 12l2.8-1.2z" stroke-width="1.1"/></svg>',
    visits: '<svg class="pa-bento-sketch" viewBox="0 0 72 54" fill="none" stroke="rgba(17,20,19,0.75)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="10" y="12" width="36" height="30" rx="6" fill="rgba(255,255,255,0.48)"/><path d="M10 21h36M19 8v6M37 8v6M18 29h8M18 35h13" stroke-dasharray="0"/><circle cx="50" cy="34" r="10" fill="rgba(255,255,255,0.7)"/><path d="M50 29v5l3.5 2"/><path d="M56 10l1 2.2L59 13l-2 .8L56 16l-1-2.2L53 13l2-.8z" stroke-width="1.1"/></svg>',
    records: '<svg class="pa-bento-sketch" viewBox="0 0 72 54" fill="none" stroke="rgba(17,20,19,0.75)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="18" y="8" width="28" height="34" rx="5" fill="rgba(255,255,255,0.38)"/><rect x="12" y="14" width="28" height="32" rx="5" fill="rgba(255,255,255,0.62)"/><path d="M18 22h16M18 28h12M18 34h8M18 40h10"/><circle cx="48" cy="34" r="9" fill="rgba(255,255,255,0.7)"/><path d="M44.5 34l2.5 2.5 4.5-5"/><path d="M55 11l1.2 2.5L59 15l-2.8 1.2L55 19l-1.2-2.8L51 15l2.8-1.2z" stroke-width="1.1"/></svg>',
    care: '<svg class="pa-bento-sketch" viewBox="0 0 72 54" fill="none" stroke="rgba(17,20,19,0.75)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="10" y="13" width="38" height="28" rx="6" fill="rgba(255,255,255,0.52)"/><path d="M17 23h14M17 29h20M17 35h10"/><circle cx="51" cy="20" r="9" fill="rgba(255,255,255,0.72)"/><path d="M51 16v8M47 20h8"/><path d="M58 37l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" stroke-width="1.1"/></svg>'
  };
  return raw(s[kind] || s.records);
};

/* ---------- home ---------- */
router.get('/', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'patient.app.view', entity: 'patient', entityId: p.id });
  const t = req.t;
  const forms = Consent.listForms(clinic.id, p.id).filter((f) => f.status === 'pending');
  const share = `https://wa.me/?text=${encodeURIComponent(`${clinic.name}: ${D.bookingLink(clinic)}`)}`;
  const next = db.get("SELECT a.*, u.name AS dentist_name FROM appointments a LEFT JOIN users u ON u.id = a.dentist_id WHERE a.patient_id = ? AND a.clinic_id = ? AND a.status = 'booked' AND a.starts_at > ? ORDER BY a.starts_at LIMIT 1", p.id, clinic.id, nowIso());
  const plans = db.all("SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? AND status = 'active'", p.id, clinic.id)
    .map((tr) => ({ ...tr, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tr.id) }));
  const recall = db.get("SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.patient_id = ? AND r.clinic_id = ? AND r.status IN ('pending','nudged','lapsed') ORDER BY r.due_on LIMIT 1", p.id, clinic.id);
  const upcomingCount = db.get("SELECT COUNT(*) AS n FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ?", p.id, clinic.id, nowIso()).n;
  const pastCount = db.get("SELECT COUNT(*) AS n FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'done'", p.id, clinic.id).n;
  const chart = Teeth.buildChartPayload(clinic.id, p.id, 'adult', { forPatient: true });
  const notedTeeth = chart.teeth.filter((x) => x.condition !== 'healthy' || x.patientNote);
  const rxList = Rx.listPrescriptions(clinic.id, p.id, { forPatient: true }).filter((r) => !r.addendum_of);
  const rxDocsCount = db.get("SELECT COUNT(*) AS n FROM documents WHERE patient_id = ? AND clinic_id = ? AND shared = 1 AND kind = 'prescription' AND addendum_of IS NULL", p.id, clinic.id).n;
  const docsCount = db.get("SELECT COUNT(*) AS n FROM documents WHERE patient_id = ? AND clinic_id = ? AND shared = 1 AND kind != 'prescription' AND addendum_of IS NULL", p.id, clinic.id).n;
  const rxCount = rxList.length + rxDocsCount;
  const bills = db.all("SELECT * FROM invoices WHERE patient_id = ? AND clinic_id = ? AND status != 'void' ORDER BY created_at DESC LIMIT 20", p.id, clinic.id);
  const billedTotal = bills.reduce((s, b) => s + (b.total || 0), 0);
  const dueTotal = bills.reduce((s, b) => s + Math.max(0, (b.total || 0) - (b.paid || 0)), 0);
  const heroTitle = forms.length
    ? `${forms.length} ${t('Pending forms')}`
    : next ? `${t('Next visit')}: ${showDateTime(next.starts_at)}` : t('All caught up');
  const heroSub = forms.length
    ? forms[0].title
    : next ? `${next.reason || 'Visit'}${next.dentist_name ? ` · ${fmtDoctor(next.dentist_name)}` : ''} · ${clinic.name}` : `${clinic.name} · ${t('You have no upcoming visit.')}`;
  res.send(patientPage(req, {
    clinic, title: 'Home', tab: 'home', patient: p, alerts: ptAlerts(req, clinic, p),
    body: html`${whoSwitch(req, p, '/p')}
      <div class="pa-desktop-grid">
        <div class="stack">
          <div class="pa-search-bar">
            ${icon('search')}
            <input type="search" placeholder="Search visits, records, teeth…" aria-label="Search visits, records, teeth" data-pt-search data-who="${req.family.length > 1 ? p.id : ''}">
            <a class="pa-search-go" href="/p/records${whoParam(req, p)}" aria-label="${t('Records')}">${icon('arrowUpRight')}</a>
          </div>
          <section class="pa-hero-sand">
            <div>
              <h2>${heroTitle}</h2>
              <p>${heroSub}</p>
            </div>
            <div class="pa-stat-chips">
              <span class="pa-stat-chip">${icon('calendar')} ${upcomingCount} ${t('Upcoming')}</span>
              <span class="pa-stat-chip">${icon('sparkle')} ${plans.length} ${t('Active plans')}</span>
              <span class="pa-stat-chip">${icon('tooth')} ${notedTeeth.length} ${t('Teeth noted')}</span>
              <span class="pa-stat-chip">${icon('shield')} ${dueTotal > 0 ? `${rupees(dueTotal)} ${t('Due balance')}` : t('Paid in full')}</span>
            </div>
          </section>
          <div class="pa-sec-head"><h3>${t('Quick Actions')}</h3><a href="/p/appointments?who=${p.id}">${t('See all')}</a></div>
          <div class="pa-bento">
            <a class="pa-bento-tile bento-lavender" href="/p/teeth?who=${p.id}">
              <div><strong>${t('My Teeth')}</strong><small>${notedTeeth.length ? `${notedTeeth.length} ${t('Teeth noted')}` : t('Interactive 3D tooth chart')}</small></div>
              <div class="pa-bento-foot">${ptSketch('teeth')}<span class="pa-bento-arrow">${icon('arrowUpRight')}</span></div>
            </a>
            <a class="pa-bento-tile bento-sand" href="/p/appointments?who=${p.id}">
              <div><strong>${t('Visits')}</strong><small>${upcomingCount} ${t('Upcoming')} · ${pastCount} ${t('Done')}</small></div>
              <div class="pa-bento-foot">${ptSketch('visits')}<span class="pa-bento-arrow">${icon('arrowUpRight')}</span></div>
            </a>
            <a class="pa-bento-tile bento-mustard" href="/p/records?who=${p.id}">
              <div><strong>${t('Records')}</strong><small>${rxCount} Rx · ${docsCount} ${t(docsCount === 1 ? 'Report' : 'Reports')} · ${bills.length} ${t(bills.length === 1 ? 'Bill' : 'Bills')}</small></div>
              <div class="pa-bento-foot">${ptSketch('records')}<span class="pa-bento-arrow">${icon('arrowUpRight')}</span></div>
            </a>
            <a class="pa-bento-tile bento-sage" href="${D.bookingLink(clinic)}">
              <div><strong>${t('Book a visit')}</strong><small>${forms.length ? `${forms.length} ${t('Pending forms')}` : t('Book or sign forms')}</small></div>
              <div class="pa-bento-foot">${ptSketch('care')}<span class="pa-bento-arrow">${icon('arrowUpRight')}</span></div>
            </a>
          </div>
        </div>
        <div class="stack">
          <div class="pa-sec-head"><h3>${t('Recent Activity')}</h3><a href="/p/records?who=${p.id}">${t('See all')}</a></div>
          ${forms.length ? html`<section class="pa-banner-lavender"><div class="pa-banner-left"><span class="pa-banner-ico">${icon('file')}</span><div><strong>${t('Forms to sign')}</strong><small>${forms[0].title}</small></div></div><form method="post" action="/p/forms/${forms[0].id}/open"><button class="btn primary sm" type="submit">${t('Read and sign')}</button></form></section>` : ''}
          <section class="pa-activity-card"><p class="label">${t('Next visit')}</p>${next ? html`<p class="big-time">${showDateTime(next.starts_at)}</p><p class="muted">${next.reason || 'Visit'}${next.dentist_name ? ` · ${fmtDoctor(next.dentist_name)}` : ''} · ${clinic.name}</p>${clinic.address ? html`<p class="small muted">${clinic.address}</p>` : ''}
            <div class="row" style="margin-top:12px"><a class="btn" href="/p/appointments?who=${p.id}">${t('Change or cancel')}</a><a class="btn quiet" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></div>` : html`<p style="margin-top:8px">${t('You have no upcoming visit.')}</p><div style="margin-top:12px"><a class="btn primary" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></div>`}</section>
          ${plans.map((tr) => { const doneN = tr.sittings.filter((s) => s.status === 'done').length; const nowIdx = tr.sittings.findIndex((s) => s.status !== 'done'); const pct = tr.total_sittings ? Math.round((doneN / tr.total_sittings) * 100) : 0;
            return html`<section class="pa-activity-card">
              <div class="pa-plan-head"><div><p class="label">${t('Treatment plan')}</p><h2>${tr.name}</h2></div><span class="pa-dot-pill ${doneN === tr.total_sittings ? 'ok' : 'accent'}">${doneN} / ${tr.total_sittings} ${t('Done')}</span></div>
              <div class="pa-plan-bar" aria-hidden="true"><div class="pa-plan-fill" style="width:${pct}%"></div></div>
              <ol class="pa-plan-steps">${tr.sittings.map((s, i) => {
                const cls = s.status === 'done' ? 'is-done' : i === nowIdx ? 'is-now' : '';
                const badge = s.status === 'done' ? '✓' : s.seq;
                const pill = s.status === 'done' ? html`<span class="pa-dot-pill ok">${t('Done')}</span>` : s.scheduled_at ? html`<span class="pa-dot-pill accent">${t('Scheduled')}</span>` : html`<span class="pa-dot-pill sand">${t('Pending')}</span>`;
                return html`<li class="pa-plan-step ${cls}"><div class="pa-plan-step-left"><span class="pa-plan-badge">${badge}</span><div class="pa-plan-step-info"><strong>${t('Sitting')} ${s.seq}</strong><small>${s.status === 'done' ? t('Done') : s.scheduled_at ? showDateTime(s.scheduled_at) : t('Date to be set by your dentist')}</small></div></div>${pill}</li>`;
              })}</ol>
            </section>`; })}
          ${rxList.length ? html`<section class="pa-activity-card">
            <div class="row between"><div><p class="label">${t('Latest prescription')}</p><strong style="display:block;margin-top:4px">${rxList[0].prescription_number}</strong><span class="small muted">${showDateYear(rxList[0].created_at)} · ${fmtDoctor(rxList[0].dentist_name)}</span></div><a class="btn sm quiet" href="/p/prescriptions/${rxList[0].id}/pdf">${t('Download PDF')}</a></div>
            <div class="pa-rx-meds">${rxList[0].items.slice(0, 3).map((it) => html`<div class="pa-rx-med"><strong>${it.medicine_name} · ${it.dose}</strong><span class="small muted">${it.frequency} · ${it.duration}</span></div>`)}</div>
          </section>` : ''}
          ${bills.length ? html`<section class="pa-activity-card">
            <div class="row between"><p class="label">${t('Billing summary')}</p><a class="small" href="/p/bills/${bills[0].id}/pdf">${t('Download PDF')}</a></div>
            <div class="pa-metric-row">
              <div class="pa-metric-box"><small>${t('Total billed')}</small><strong>${rupees(billedTotal)}</strong></div>
              <div class="pa-metric-box"><small>${t('Due balance')}</small><strong>${dueTotal > 0 ? rupees(dueTotal) : '₹0'}</strong></div>
            </div>
          </section>` : ''}
          ${notedTeeth.length ? html`<section class="pa-activity-card">
            <div class="row between"><p class="label">${t('Dentist notes')}</p><a class="small" href="/p/teeth?who=${p.id}">${t('My Teeth')} ↗</a></div>
            <p class="small" style="margin:6px 0 0"><strong>${t('Tooth')} ${notedTeeth[0].code}</strong> · ${t(notedTeeth[0].label)}${notedTeeth[0].patientNote ? ` — ${notedTeeth[0].patientNote}` : ''}</p>
          </section>` : ''}
          ${recall ? html`<section class="pa-activity-card"><p class="label">${t('Routine care')}</p><h2 style="margin-top:6px">${recall.label}</h2><p class="muted">${recall.due_on <= localDate() ? t('Due now') : `Due ${showLocalDate(recall.due_on)}`}</p><div style="margin-top:12px"><a class="btn primary" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></div></section>` : ''}
          <section class="pa-activity-card stack"><p class="label">${clinic.name}</p>${clinic.address ? html`<p class="small muted">${clinic.address}</p>` : ''}<div class="row"><a class="btn sm" href="tel:${clinic.phone}">${t('Call clinic')}</a><a class="btn sm quiet" href="${share}" target="_blank" rel="noopener noreferrer">${t('Share booking link')}</a></div></section>
        </div>
      </div>`
  }));
});

/* ---------- visits ---------- */
router.get('/appointments', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const t = req.t;
  const up = db.all("SELECT a.*, u.name AS dentist_name FROM appointments a LEFT JOIN users u ON u.id = a.dentist_id WHERE a.patient_id = ? AND a.clinic_id = ? AND a.status = 'booked' AND a.starts_at > ? ORDER BY a.starts_at", p.id, clinic.id, nowIso());
  const past = db.all("SELECT a.*, u.name AS dentist_name FROM appointments a LEFT JOIN users u ON u.id = a.dentist_id WHERE a.patient_id = ? AND a.clinic_id = ? AND a.status IN ('done','no_show','cancelled') ORDER BY a.starts_at DESC LIMIT 12", p.id, clinic.id);
  const dotCls = { done: 'ok', no_show: 'alert', cancelled: 'sand' };
  res.send(patientPage(req, {
    clinic, title: 'Visits', tab: 'appointments', patient: p, alerts: ptAlerts(req, clinic, p),
    body: html`${whoSwitch(req, p, '/p/appointments')}
      ${up.length ? html`<section class="pa-banner-lavender"><div class="pa-banner-left"><span class="pa-banner-ico">${icon('calendar')}</span><div><strong>${showDateTime(up[0].starts_at)}</strong><small>${up[0].reason || 'Visit'}${up[0].dentist_name ? ` · ${fmtDoctor(up[0].dentist_name)}` : ''} · ${clinic.name}</small></div></div><a class="btn primary sm" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></section>`
        : html`<section class="pa-banner-lavender"><div class="pa-banner-left"><span class="pa-banner-ico">${icon('calendar')}</span><div><strong>${t('You have no upcoming visit.')}</strong><small>${clinic.name}</small></div></div><a class="btn primary sm" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></section>`}
      <div class="pa-filter-row" role="group" aria-label="Filter visits">
        <button type="button" class="pa-filter-pill is-active" data-pt-filter="all">${t('All')}</button>
        <button type="button" class="pa-filter-pill" data-pt-filter="upcoming">${t('Upcoming')}</button>
        <button type="button" class="pa-filter-pill" data-pt-filter="past">${t('Past')}</button>
      </div>
      <section class="pa-list-card">
        ${up.map((a) => html`<div class="pa-list-row" data-pt-item="upcoming">
          <div class="pa-row-left"><span class="pa-row-ico">${icon('calendar')}</span><div class="pa-row-text"><strong>${showDateTime(a.starts_at)}</strong><small>${a.reason || 'Visit'}${a.dentist_name ? ` · ${fmtDoctor(a.dentist_name)}` : ''}</small></div></div>
          <div class="pa-row-right"><span class="pa-dot-pill accent">${t('Upcoming')}</span><form method="post" action="/p/appointments/${a.id}/cancel" data-confirm="Cancel this visit? The clinic will help you pick a new time."><input type="hidden" name="who" value="${p.id}"><button class="btn danger sm" type="submit">${t('Cancel or reschedule')}</button></form></div>
        </div>`)}
        ${past.map((a) => html`<div class="pa-list-row" data-pt-item="past">
          <div class="pa-row-left"><span class="pa-row-ico">${icon('calendar')}</span><div class="pa-row-text"><strong>${showDateYear(a.starts_at)}</strong><small>${a.reason || 'Visit'}${a.dentist_name ? ` · ${fmtDoctor(a.dentist_name)}` : ''}</small></div></div>
          <div class="pa-row-right"><span class="pa-dot-pill ${dotCls[a.status] || 'sand'}">${t(a.status === 'done' ? 'Done' : a.status === 'no_show' ? 'No-show' : 'Cancelled')}</span></div>
        </div>`)}
        ${!up.length && !past.length ? html`<div class="pa-list-row"><span class="muted">${t('No upcoming visits')}</span><a class="btn primary sm" href="${D.bookingLink(clinic)}">${t('Book a visit')}</a></div>` : ''}
      </section>`
  }));
});
router.post('/appointments/:id/cancel', (req, res) => {
  const p = who({ ...req, query: { who: req.body.who }, family: req.family });
  const clinic = D.getClinic(p.clinic_id);
  const a = db.get("SELECT * FROM appointments WHERE id = ? AND clinic_id = ? AND patient_id = ? AND status = 'booked'", req.params.id, clinic.id, p.id);
  if (!a) throw new D.UserError('That visit can no longer be changed.', 404);
  db.tx(() => {
    D.cancelAppointment(clinic, a.id, { actor: pActor(req) });
    if (a.sitting_id) {
      db.run("UPDATE sittings SET status = 'reschedule_requested', flagged_at = COALESCE(flagged_at, ?) WHERE id = ? AND status != 'done'", nowIso(), a.sitting_id);
      D.openTask(clinic.id, p.id, 'reschedule', 'sitting', a.sitting_id, 'Cancelled in the patient app. Offer new times.');
    } else D.openTask(clinic.id, p.id, 'reschedule', 'appointment', a.id, 'Cancelled in the patient app. Offer new times.');
  });
  res.flash('Visit cancelled. The clinic will contact you, or you can book a new time yourself.');
  res.redirect(`/p/appointments${whoParam(req, p)}`);
});

/* ---------- my teeth (3D odontogram, read-only) ---------- */
router.get('/teeth', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'patient.teeth.view', entity: 'patient', entityId: p.id });
  const dentition = req.query.set === 'primary' ? 'primary' : 'adult';
  const payload = Teeth.buildChartPayload(clinic.id, p.id, dentition, { forPatient: true });
  const noted = payload.teeth.filter((t) => t.condition !== 'healthy' || t.patientNote);
  const t = req.t;
  res.send(patientPage(req, {
    clinic, title: 'My Teeth', tab: 'teeth', patient: p, alerts: ptAlerts(req, clinic, p),
    body: html`${whoSwitch(req, p, '/p/teeth')}
      <div class="pa-banner-lavender">
        <div class="pa-banner-left"><span class="pa-banner-ico">${icon('tooth')}</span><div><strong>${t('My Teeth')}</strong><small>${clinic.name}</small></div></div>
        <nav class="seg" aria-label="Dentition"><a href="/p/teeth?who=${p.id}" ${dentition === 'adult' ? raw('aria-current="page"') : ''}>${t('Adult')}</a><a href="/p/teeth?who=${p.id}&set=primary" ${dentition === 'primary' ? raw('aria-current="page"') : ''}>${t('Primary')}</a></nav>
      </div>
      ${odontogramWidget({ payload, forPatient: true, t })}
      ${noted.length ? html`<div class="pa-sec-head"><h3>${t('Dentist notes')}</h3></div><section class="pa-list-card">${noted.map((x) => html`<div class="pa-list-row"><div class="pa-row-left"><span class="pa-row-ico">${icon('tooth')}</span><div class="pa-row-text"><strong>${t('Tooth')} ${x.code}${x.isExtra ? ` (${x.positionLabel})` : ''}</strong><small>${t(x.label)}${x.patientNote ? ` · ${x.patientNote}` : ''}</small></div></div></div>`)}</section>` : ''}`
  }));
});

/* ---------- records ---------- */
router.get('/records', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const t = req.t;
  audit({ clinicId: clinic.id, ...pActor(req), action: 'records.view', entity: 'patient', entityId: p.id });
  const rxList = Rx.listPrescriptions(clinic.id, p.id, { forPatient: true }).filter((r) => !r.addendum_of);
  const docs = db.all('SELECT * FROM documents WHERE patient_id = ? AND clinic_id = ? AND shared = 1 ORDER BY created_at DESC', p.id, clinic.id);
  const label = { prescription: 'Prescription', xray: 'X-ray', report: 'Report', note: 'Note', lab: 'Lab report', consent: 'Consent' };
  const bills = db.all("SELECT * FROM invoices WHERE patient_id = ? AND clinic_id = ? AND status != 'void' ORDER BY created_at DESC LIMIT 30", p.id, clinic.id);
  const forms = Consent.listForms(clinic.id, p.id).filter((f) => f.status === 'pending');
  res.send(patientPage(req, {
    clinic, title: 'Records', tab: 'records', patient: p, alerts: ptAlerts(req, clinic, p),
    body: html`${whoSwitch(req, p, '/p/records')}
      ${forms.length ? html`<section class="pa-banner-lavender"><div class="pa-banner-left"><span class="pa-banner-ico">${icon('file')}</span><div><strong>${forms[0].title}</strong><small>${t('Forms to sign')}</small></div></div><form method="post" action="/p/forms/${forms[0].id}/open"><button class="btn primary sm" type="submit">${t('Read and sign')}</button></form></section>`
        : html`<section class="pa-banner-lavender"><div class="pa-banner-left"><span class="pa-banner-ico">${icon('file')}</span><div><strong>${t('Records')}</strong><small>${clinic.name}</small></div></div><span class="pa-dot-pill ok">${t('Ready')}</span></section>`}
      <div class="pa-filter-row" role="group" aria-label="Filter records">
        <button type="button" class="pa-filter-pill is-active" data-pt-filter="all">${t('All')}</button>
        <button type="button" class="pa-filter-pill" data-pt-filter="rx">${t('Prescriptions')}</button>
        <button type="button" class="pa-filter-pill" data-pt-filter="doc">${t('Reports')}</button>
        <button type="button" class="pa-filter-pill" data-pt-filter="bill">${t('Bills')}</button>
      </div>
      <section class="pa-list-card">
        ${rxList.map((r) => html`<div class="pa-list-row" data-pt-item="rx">
          <div class="pa-row-left"><span class="pa-row-ico">${icon('file')}</span><div class="pa-row-text"><strong>${r.prescription_number}</strong><small>${showDateYear(r.created_at)} · ${fmtDoctor(r.dentist_name)}${r.diagnosis ? ` · ${r.diagnosis}` : ''}</small>${r.items?.length ? html`<small>${r.items.map((it) => `${it.medicine_name} (${it.dose}, ${it.frequency})`).join(' · ')}</small>` : ''}</div></div>
          <div class="pa-row-right"><span class="pa-dot-pill accent">Rx</span><a class="btn sm quiet" href="/p/prescriptions/${r.id}/pdf">${t('Download')}</a></div>
        </div>`)}
        ${docs.map((d) => html`<div class="pa-list-row" data-pt-item="${d.kind === 'prescription' ? 'rx' : 'doc'}">
          <div class="pa-row-left"><span class="pa-row-ico">${icon('file')}</span><div class="pa-row-text"><strong>${d.title}</strong><small>${showDateYear(d.created_at)} · ${label[d.kind] || d.kind}</small></div></div>
          <div class="pa-row-right"><span class="pa-dot-pill ok">${label[d.kind] || 'Doc'}</span>${d.path ? html`<a class="btn sm quiet" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">${t('Open file')}</a>` : html`<a class="btn sm quiet" href="/p/documents/${d.addendum_of || d.id}/pdf">${t('Download')}</a>`}</div>
        </div>`)}
        ${bills.map((i) => html`<div class="pa-list-row" data-pt-item="bill">
          <div class="pa-row-left"><span class="pa-row-ico">${icon('file')}</span><div class="pa-row-text"><strong>${i.number}</strong><small>${showDateYear(i.created_at)} · ${rupees(i.total)}${i.status === 'open' ? ` · ${rupees(i.total - i.paid)} ${t('due')}` : ` · ${t('paid')}`}</small></div></div>
          <div class="pa-row-right"><span class="pa-dot-pill ${i.status === 'open' ? 'warn' : 'ok'}">${i.status === 'open' ? t('Open') : t('Paid')}</span><a class="btn sm quiet" href="/p/bills/${i.id}/pdf">${t('Download')}</a></div>
        </div>`)}
        ${!rxList.length && !docs.length && !bills.length ? html`<div class="pa-list-row"><span class="muted">No records yet. Prescriptions, X-rays and reports your clinic shares will appear here.</span></div>` : ''}
      </section>`
  }));
});

/* ---------- privacy and data ---------- */
router.get('/privacy', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const t = req.t;
  const pending = db.get("SELECT 1 FROM tasks WHERE clinic_id = ? AND patient_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL", clinic.id, p.id);
  res.send(patientPage(req, {
    clinic, title: 'Privacy', tab: 'privacy', patient: p, alerts: ptAlerts(req, clinic, p),
    body: html`${whoSwitch(req, p, '/p/privacy')}
      <section class="pa-banner-lavender">
        <div class="pa-banner-left"><span class="pa-banner-ico">${icon('sparkle')}</span><div><strong>${t('How can we help?')}</strong><small>${clinic.name} · ${t('Your data')}</small></div></div>
        <span class="pa-dot-pill ${p.opt_in ? 'ok' : 'sand'}">${p.opt_in ? t('On') : t('Off')}</span>
      </section>
      <section class="pa-activity-card">
        <h3 style="margin:0 0 8px">${t('Try Asking')}</h3>
        <div class="pa-prompt-list">
          <details class="pa-faq-item"><summary><span>${t('How do I reschedule my visit?')}</span>${icon('arrowUpRight')}</summary><div class="pa-faq-body">Open the Visits tab to cancel an upcoming slot, or call ${clinic.name} at ${clinic.phone} to pick a new time.</div></details>
          <details class="pa-faq-item"><summary><span>${t('Where are my X-rays & prescriptions?')}</span>${icon('arrowUpRight')}</summary><div class="pa-faq-body">All shared prescriptions, lab reports, X-rays, and bills appear in the Records tab as downloadable PDFs.</div></details>
          <details class="pa-faq-item"><summary><span>${t('How do WhatsApp reminders work?')}</span>${icon('arrowUpRight')}</summary><div class="pa-faq-body">When enabled, ${clinic.name} sends visit reminders and post-treatment check-ins on WhatsApp. You can turn this off anytime below.</div></details>
          <details class="pa-faq-item"><summary><span>${t('Who can view my dental records?')}</span>${icon('arrowUpRight')}</summary><div class="pa-faq-body">Only authorised dentists and staff at ${clinic.name} and your signed-in mobile number can access your records.</div></details>
        </div>
      </section>
      <section class="pa-activity-card">
        <h3 style="margin:0 0 8px">${t('Your data')}</h3>
        <div class="pa-prompt-list">
          <div class="pa-prompt-pill"><span>${t('WhatsApp messages')}</span><form method="post" action="/p/consent"><input type="hidden" name="who" value="${p.id}"><input type="hidden" name="on" value="${p.opt_in ? '0' : '1'}"><button class="btn sm ${p.opt_in ? 'quiet' : 'primary'}" type="submit">${p.opt_in ? t('Turn off WhatsApp messages') : t('Turn on WhatsApp messages')}</button></form></div>
          <a class="pa-prompt-pill" href="/p/export.json?who=${p.id}"><span>${t('Download my data')}</span><span class="pa-dot-pill accent">${t('Download')}</span></a>
          <div class="pa-prompt-pill"><span>${t('Delete my data')}</span>${pending ? html`<span class="pa-dot-pill warn">${t('Request sent')}</span>` : html`<form method="post" action="/p/erasure" data-confirm="Ask ${clinic.name} to delete your data?"><input type="hidden" name="who" value="${p.id}"><button class="btn sm danger" type="submit">${t('Request deletion')}</button></form>`}</div>
          ${langToggle(req.lang, '/p/privacy') ? html`<div class="pa-prompt-pill"><span>${t('Language')}</span>${langToggle(req.lang, '/p/privacy')}</div>` : ''}
        </div>
      </section>
      <div class="pa-sec-head"><h3>${t('Quick Care')}</h3></div>
      <div class="pa-quick-strip">
        <a class="pa-quick-sq bento-lavender" href="/p/records?who=${p.id}">${icon('file')}<span>${t('Records')}</span></a>
        <a class="pa-quick-sq bento-sand" href="${D.bookingLink(clinic)}">${icon('calendar')}<span>${t('Book a visit')}</span></a>
        <a class="pa-quick-sq bento-mustard" href="/p/export.json?who=${p.id}">${icon('shield')}<span>${t('Download')}</span></a>
        <form method="post" action="/p/logout" data-clear-cache style="display:contents"><button class="pa-quick-sq bento-sage" type="submit">${icon('arrowLeft')}<span>${t('Sign out')}</span></button></form>
      </div>`
  }));
});
const whoBody = (req) => who({ family: req.family, query: { who: req.body.who } });
router.post('/consent', (req, res) => {
  const p = whoBody(req);
  D.setOptIn(D.getClinic(p.clinic_id), p, req.body.on === '1', 'patient_app', pActor(req));
  res.flash(req.body.on === '1' ? 'WhatsApp messages are on.' : 'WhatsApp messages are off. The clinic may still call you about your care.');
  res.redirect(`/p/privacy${whoParam(req, p)}`);
});
router.get('/export.json', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'patient.export', entity: 'patient', entityId: p.id });
  res.set({ 'Content-Disposition': 'attachment; filename="my-data.json"', 'Cache-Control': 'no-store' }).json(D.exportPatient(clinic, p.id));
});
router.post('/erasure', (req, res) => {
  const p = whoBody(req);
  const clinic = D.getClinic(p.clinic_id);
  D.openTask(clinic.id, p.id, 'erasure_request', 'patient', p.id, 'Patient asked for their data to be deleted. Review, then erase from the patient record.');
  audit({ clinicId: clinic.id, ...pActor(req), action: 'patient.erasure_request', entity: 'patient', entityId: p.id });
  res.flash('Request sent. The clinic will confirm once it is done.');
  res.redirect(`/p/privacy${whoParam(req, p)}`);
});
