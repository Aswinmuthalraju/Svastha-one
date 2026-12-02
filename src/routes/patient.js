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

const ptAuth = (opts) => authPage({ ...opts, bodyClass: 'patient-auth', head: '<link rel="stylesheet" href="/patient-css/patient.css?v=2">' });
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
const whoSwitch = (req, p, base) => (req.family.length > 1
  ? html`<div class="row" style="margin-bottom:14px" role="group" aria-label="Family member">${req.family.map((f) => html`<a class="btn sm ${f.id === p.id ? 'primary' : 'quiet'}" href="${base}?who=${f.id}">${f.name.split(' ')[0]}</a>`)}</div>` : '');

/* ---------- home ---------- */
router.get('/', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'patient.app.view', entity: 'patient', entityId: p.id });
  const t = req.t;
  const forms = Consent.listForms(clinic.id, p.id).filter((f) => f.status === 'pending');
  const share = `https://wa.me/?text=${encodeURIComponent(`${clinic.name}: ${D.bookingLink(clinic)}`)}`;
  const next = db.get("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at LIMIT 1", p.id, clinic.id, nowIso());
  const plans = db.all("SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? AND status = 'active'", p.id, clinic.id)
    .map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const recall = db.get("SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.patient_id = ? AND r.clinic_id = ? AND r.status IN ('pending','nudged','lapsed') ORDER BY r.due_on LIMIT 1", p.id, clinic.id);
  res.send(patientPage(req, {
    clinic, title: 'Home', tab: 'home',
    body: html`${whoSwitch(req, p, '/p')}<h1>${t('Hello')}, ${p.name.split(' ')[0]}</h1>
      <div class="pa-home-grid">
        <div class="stack">
          ${forms.length ? html`<section class="panel focus"><p class="label">${t('Forms to sign')}</p>${forms.map((f) => html`<div class="row between" style="margin-top:10px"><strong>${f.title}</strong><form method="post" action="/p/forms/${f.id}/open"><button class="btn primary" type="submit">${t('Read and sign')}</button></form></div>`)}</section>` : ''}
          <section class="panel"><p class="label">${t('Next visit')}</p>${next ? html`<p class="big-time" style="margin-top:8px">${showDateTime(next.starts_at)}</p><p class="muted">${next.reason || 'Visit'} at ${clinic.name}</p><p class="small muted" style="margin-top:4px">${clinic.address || ''}</p>
            <div class="row" style="margin-top:12px"><a class="btn" href="/p/appointments">${t('Change or cancel')}</a></div>` : html`<p style="margin-top:8px">${t('You have no upcoming visit.')}</p><div style="margin-top:12px"><a class="btn primary" href="/c/${clinic.slug}/book">${t('Book a visit')}</a></div>`}</section>
        </div>
        <div class="stack">
          ${plans.map((tr) => { const doneN = tr.sittings.filter((s) => s.status === 'done').length; const nowIdx = tr.sittings.findIndex((s) => s.status !== 'done');
            return html`<section class="panel"><p class="label">${t('Treatment plan')}</p><h2 style="margin-top:6px">${tr.name}</h2><p class="muted">${doneN} of ${tr.total_sittings} sittings done</p>
              <ol class="plan-steps">${tr.sittings.map((s, i) => html`<li class="${s.status === 'done' ? 'done' : i === nowIdx ? 'now' : ''}"><span class="pip"></span><span><strong>Sitting ${s.seq}</strong> ${s.status === 'done' ? html`<span class="muted">· done</span>` : s.scheduled_at ? html`<br><span class="muted">${showDateTime(s.scheduled_at)}</span>` : html`<br><span class="muted">Date to be set by your dentist</span>`}</span></li>`)}</ol></section>`; })}
          ${recall ? html`<section class="panel"><p class="label">${t('Routine care')}</p><h2 style="margin-top:6px">${recall.label}</h2><p class="muted">${recall.due_on <= localDate() ? 'Due now' : `Due ${showLocalDate(recall.due_on)}`}</p><div style="margin-top:12px"><a class="btn primary" href="/c/${clinic.slug}/book">${t('Book a time')}</a></div></section>` : ''}
          <section class="panel stack"><p class="label">${clinic.name}</p><p class="small muted"><a href="tel:${clinic.phone}">${clinic.phone}</a></p><p><a class="btn quiet" href="${share}" target="_blank" rel="noopener noreferrer">Share the booking link on WhatsApp</a></p></section>
        </div>
      </div>`
  }));
});

/* ---------- visits ---------- */
router.get('/appointments', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const up = db.all("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at", p.id, clinic.id, nowIso());
  const past = db.all("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status IN ('done','no_show','cancelled') ORDER BY starts_at DESC LIMIT 10", p.id, clinic.id);
  const t = req.t;
  res.send(patientPage(req, {
    clinic, title: 'Visits', tab: 'appointments',
    body: html`${whoSwitch(req, p, '/p/appointments')}<h1>${t('Visits')}</h1>
      <section class="stack" style="margin-top:14px"><p class="label">${t('Upcoming')}</p>${up.length ? up.map((a) => html`<div class="panel"><p class="big-time">${showDateTime(a.starts_at)}</p><p class="muted">${a.reason || 'Visit'}</p>
        <form method="post" action="/p/appointments/${a.id}/cancel" class="row" style="margin-top:12px" data-confirm="Cancel this visit? The clinic will help you pick a new time."><input type="hidden" name="who" value="${p.id}"><button class="btn danger" type="submit">${t('Cancel or reschedule')}</button></form></div>`)
        : empty(t('No upcoming visits'), html`<a href="/c/${clinic.slug}/book">${t('Book a visit')}</a>`)}</section>
      <section class="stack" style="margin-top:24px"><p class="label">${t('Earlier')}</p>${past.length ? html`<ul class="list">${past.map((a) => html`<li><span>${showDateYear(a.starts_at)}<br><span class="small muted">${a.reason || 'Visit'}</span></span>${statusChip(a.status, t)}</li>`)}</ul>` : html`<p class="muted">${t('Nothing yet.')}</p>`}</section>`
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
  res.redirect('/p/appointments');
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
    clinic, title: 'My Teeth', tab: 'teeth',
    body: html`${whoSwitch(req, p, '/p/teeth')}
      <div class="row between" style="margin-bottom:12px"><h1>${t('My Teeth')}</h1>
        <nav class="seg" aria-label="Dentition"><a href="/p/teeth?who=${p.id}" ${dentition === 'adult' ? raw('aria-current="page"') : ''}>${t('Adult')}</a><a href="/p/teeth?who=${p.id}&set=primary" ${dentition === 'primary' ? raw('aria-current="page"') : ''}>${t('Primary')}</a></nav>
      </div>
      <p class="muted" style="margin-bottom:14px">Your personal 3D dental model from ${clinic.name}. Tap any tooth to see its condition and your dentist's explanation.</p>
      ${odontogramWidget({ payload, forPatient: true, t })}
      ${noted.length ? html`<h2 style="margin-top:22px">${t('Dentist notes')}</h2><ul class="list" style="margin-top:10px">${noted.map((x) => html`<li><span><strong>${t('Tooth')} ${x.code}${x.isExtra ? ` (${x.positionLabel})` : ''}</strong> · ${t(x.label)}${x.patientNote ? html`<br><span class="small">${x.patientNote}</span>` : ''}</span></li>`)}</ul>` : ''}`
  }));
});

/* ---------- records ---------- */
router.get('/records', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'records.view', entity: 'patient', entityId: p.id });
  const rxList = Rx.listPrescriptions(clinic.id, p.id, { forPatient: true }).filter((r) => !r.addendum_of);
  const docs = db.all('SELECT * FROM documents WHERE patient_id = ? AND clinic_id = ? AND shared = 1 ORDER BY created_at DESC', p.id, clinic.id);
  const label = { prescription: 'Prescription', xray: 'X-ray', report: 'Report', note: 'Note', lab: 'Lab report', consent: 'Consent' };
  const bills = db.all("SELECT * FROM invoices WHERE patient_id = ? AND clinic_id = ? AND status != 'void' ORDER BY created_at DESC LIMIT 30", p.id, clinic.id);
  const t = req.t;
  res.send(patientPage(req, {
    clinic, title: 'Records', tab: 'records',
    body: html`${whoSwitch(req, p, '/p/records')}<h1>${t('Records')}</h1><p class="muted">Shared by ${clinic.name}.</p>
      ${rxList.length ? html`<h2 style="margin-top:20px">${t('Prescriptions')}</h2><div class="stack" style="margin-top:10px">${rxList.map((r) => html`<article class="panel">
        <div class="row between"><strong>${r.prescription_number}</strong>${chip('Prescription', 'accent')}</div>
        <p class="small muted">${showDateYear(r.created_at)} · Dr. ${r.dentist_name}${r.council_reg ? ` (Reg. ${r.council_reg})` : ''}</p>
        ${r.diagnosis ? html`<p class="small" style="margin-top:6px"><strong>Diagnosis:</strong> ${r.diagnosis}</p>` : ''}
        <ul class="list" style="margin-top:8px">${r.items.map((it) => html`<li><span><strong>${it.medicine_name}</strong> · ${it.dose}<br><span class="small muted">${it.frequency} · ${it.duration}${it.instructions ? ` · ${it.instructions}` : ''}</span></span></li>`)}</ul>
        ${r.advice ? html`<p class="small" style="margin-top:8px">${r.advice}</p>` : ''}
        <p style="margin-top:12px"><a class="btn quiet" href="/p/prescriptions/${r.id}/pdf">${t('Download PDF')}</a></p>
      </article>`)}</div>` : ''}
      <div class="stack" style="margin-top:14px">${docs.length ? docs.map((d) => html`<article class="panel"><div class="row between"><strong>${d.title}</strong>${chip(label[d.kind])}</div><p class="small muted">${showDateYear(d.created_at)}</p>
        ${d.body ? html`<p style="margin-top:10px;white-space:pre-wrap">${d.body}</p>` : ''}${d.path ? html`<p style="margin-top:12px"><a class="btn" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">${t('Open file')}</a></p>` : !d.addendum_of ? html`<p style="margin-top:12px"><a class="btn quiet" href="/p/documents/${d.id}/pdf">${t('Download')}</a></p>` : ''}</article>`)
        : (!rxList.length ? empty(t('No records yet'), 'Prescriptions, X-rays and reports your clinic shares will appear here.') : '')}</div>
      ${bills.length ? html`<h2 style="margin-top:24px">${t('Bills')}</h2><ul class="list" style="margin-top:10px">${bills.map((i) => html`<li><span><strong>${i.number}</strong><br><span class="small muted">${showDateYear(i.created_at)} · ${rupees(i.total)}${i.status === 'open' ? ` · ${rupees(i.total - i.paid)} due` : ' · paid'}</span></span><a class="btn sm" href="/p/bills/${i.id}/pdf">${t('Download')}</a></li>`)}</ul>` : ''}`
  }));
});

/* ---------- privacy and data ---------- */
router.get('/privacy', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const pending = db.get("SELECT 1 FROM tasks WHERE clinic_id = ? AND patient_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL", clinic.id, p.id);
  const t = req.t;
  res.send(patientPage(req, {
    clinic, title: 'Privacy', tab: 'privacy',
    body: html`${whoSwitch(req, p, '/p/privacy')}<h1>${t('Your data')}</h1><p class="muted">${clinic.name} holds your details to care for you. Svastha One processes them for the clinic.</p>
      <section class="panel stack"><div class="row between"><div><strong>${t('WhatsApp messages')}</strong><div class="small muted">Reminders and follow-ups about your care.</div></div>${p.opt_in ? chip(t('On'), 'ok') : chip(t('Off'))}</div>
        <form method="post" action="/p/consent"><input type="hidden" name="who" value="${p.id}"><input type="hidden" name="on" value="${p.opt_in ? '0' : '1'}"><button class="btn ${p.opt_in ? 'quiet' : 'primary'}" type="submit">${p.opt_in ? t('Turn off WhatsApp messages') : t('Turn on WhatsApp messages')}</button></form></section>
      <section class="panel stack"><strong>${t('Download my data')}</strong><p class="small muted">Everything the clinic holds about you in one file.</p><a class="btn" href="/p/export.json?who=${p.id}">${t('Download')}</a></section>
      <section class="panel stack"><strong>${t('Delete my data')}</strong><p class="small muted">Send a deletion request to ${clinic.name}. The clinic reviews it. Some records may have to be kept for a period required by law.</p>
        ${pending ? chip(t('Request sent'), 'warn') : html`<form method="post" action="/p/erasure" data-confirm="Ask ${clinic.name} to delete your data?"><input type="hidden" name="who" value="${p.id}"><button class="btn danger" type="submit">${t('Request deletion')}</button></form>`}</section>
      ${langToggle(req.lang, '/p/privacy') ? html`<section class="panel stack"><strong>${t('Language')}</strong>${langToggle(req.lang, '/p/privacy')}</section>` : ''}
      <form method="post" action="/p/logout" data-clear-cache style="margin-top:24px"><button class="btn quiet" type="submit">${t('Sign out')}</button></form>`
  }));
});
const whoBody = (req) => who({ family: req.family, query: { who: req.body.who } });
router.post('/consent', (req, res) => {
  const p = whoBody(req);
  D.setOptIn(D.getClinic(p.clinic_id), p, req.body.on === '1', 'patient_app', pActor(req));
  res.flash(req.body.on === '1' ? 'WhatsApp messages are on.' : 'WhatsApp messages are off. The clinic may still call you about your care.');
  res.redirect('/p/privacy');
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
  res.redirect('/p/privacy');
});
