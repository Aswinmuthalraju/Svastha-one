import { Router } from 'express';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { requirePatient } from '../middleware.js';
import { patientPage, authPage, empty, chip, statusChip, icon } from '../views/layout.js';
import { createSession, destroySession, cookieOpts, rateLimit, hmac, safeEqual, signFileLink, PATIENT_COOKIE } from '../lib/auth.js';
import { sendOtp } from '../lib/whatsapp/index.js';
import { otp as makeOtp, id } from '../lib/ids.js';
import { normalizePhone, maskPhone } from '../lib/phone.js';
import { nowIso, addMs, showDateTime, showDate, showLocalDate, showDateYear, localDate } from '../lib/dates.js';
import { audit } from '../lib/audit.js';

export const router = Router();
const pActor = (req) => ({ actorType: 'patient', actorId: req.patientSession.phone });

/* ---------- sign in with phone + one-time code ---------- */
router.get('/login', (req, res) => {
  if (req.patientSession) return res.redirect('/p');
  res.send(authPage({
    title: 'Patient sign in',
    body: html`<div class="panel stack"><h1>Your visits and records</h1><p class="muted">Enter the mobile number you gave your clinic. We send a 6-digit code on WhatsApp.</p>
      ${req.flash ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : ''}
      <form method="post" action="/p/login" class="stack"><div class="field"><label for="phone">Mobile number</label><input id="phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="98400 12345" required autofocus></div>
      <button class="btn primary block" type="submit" style="min-height:46px">Send code</button></form>
      <p class="small muted">Clinic staff? <a href="/login">Sign in here</a>.</p></div>`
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
  res.send(authPage({
    title: 'Enter code',
    body: html`<div class="panel stack"><h1>Enter your code</h1><p class="muted">If ${maskPhone(phone)} is registered with a clinic, a code is on its way on WhatsApp.</p>
      ${req.flash ? html`<div class="flash ${req.flash.type === 'error' ? 'error' : ''}" role="status">${req.flash.msg}</div>` : ''}
      <form method="post" action="/p/verify" class="stack"><input type="hidden" name="phone" value="${phone}">
      <div class="field"><label for="code">6-digit code</label><input id="code" name="code" class="otp-input" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></div>
      <button class="btn primary block" type="submit" style="min-height:46px">Sign in</button></form><p class="small"><a href="/p/login">Use a different number</a></p></div>`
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
  const first = db.get('SELECT clinic_id FROM patients WHERE phone = ? AND deleted_at IS NULL LIMIT 1', phone);
  if (!first) fail();
  const s = createSession({ kind: 'patient', phone, clinicId: first.clinic_id });
  res.cookie(PATIENT_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  audit({ clinicId: first.clinic_id, actorType: 'patient', actorId: phone, action: 'patient.login' });
  res.redirect('/p');
});

router.post('/logout', (req, res) => {
  destroySession(req.cookies[PATIENT_COOKIE]);
  res.clearCookie(PATIENT_COOKIE, { path: '/' });
  res.redirect('/p/login?out=1');
});
router.get('/offline', (req, res) => res.send(authPage({ title: 'Offline', body: html`<div class="panel stack"><h1>You are offline</h1><p class="muted">Pages you opened recently still work. Reconnect to see anything new.</p><a class="btn" href="/p">Try again</a></div>` })));

router.use(requirePatient);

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
  const next = db.get("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at LIMIT 1", p.id, clinic.id, nowIso());
  const plans = db.all("SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? AND status = 'active'", p.id, clinic.id)
    .map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const recall = db.get("SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.patient_id = ? AND r.clinic_id = ? AND r.status IN ('pending','nudged','lapsed') ORDER BY r.due_on LIMIT 1", p.id, clinic.id);
  res.send(patientPage(req, {
    title: 'Home', tab: 'home',
    body: html`${whoSwitch(req, p, '/p')}<h1>Hello, ${p.name.split(' ')[0]}</h1>
      <section class="panel"><p class="label">Next visit</p>${next ? html`<p class="big-time" style="margin-top:8px">${showDateTime(next.starts_at)}</p><p class="muted">${next.reason || 'Visit'} at ${clinic.name}</p><p class="small muted" style="margin-top:4px">${clinic.address || ''}</p>
        <div class="row" style="margin-top:12px"><a class="btn" href="/p/appointments">Change or cancel</a></div>` : html`<p style="margin-top:8px">You have no upcoming visit.</p><div style="margin-top:12px"><a class="btn primary" href="/c/${clinic.slug}/book">Book a visit</a></div>`}</section>
      ${plans.map((t) => { const doneN = t.sittings.filter((s) => s.status === 'done').length; const nowIdx = t.sittings.findIndex((s) => s.status !== 'done');
        return html`<section class="panel"><p class="label">Treatment plan</p><h2 style="margin-top:6px">${t.name}</h2><p class="muted">${doneN} of ${t.total_sittings} sittings done</p>
          <ol class="plan-steps">${t.sittings.map((s, i) => html`<li class="${s.status === 'done' ? 'done' : i === nowIdx ? 'now' : ''}"><span class="pip"></span><span><strong>Sitting ${s.seq}</strong> ${s.status === 'done' ? html`<span class="muted">· done</span>` : s.scheduled_at ? html`<br><span class="muted">${showDateTime(s.scheduled_at)}</span>` : html`<br><span class="muted">Date to be set by your dentist</span>`}</span></li>`)}</ol></section>`; })}
      ${recall ? html`<section class="panel"><p class="label">Routine care</p><h2 style="margin-top:6px">${recall.label}</h2><p class="muted">${recall.due_on <= localDate() ? 'Due now' : `Due ${showLocalDate(recall.due_on)}`}</p><div style="margin-top:12px"><a class="btn primary" href="/c/${clinic.slug}/book">Book a time</a></div></section>` : ''}
      <p class="small muted" style="margin-top:20px">${clinic.name} · <a href="tel:${clinic.phone}">${clinic.phone}</a></p>`
  }));
});

/* ---------- visits ---------- */
router.get('/appointments', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const up = db.all("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status = 'booked' AND starts_at > ? ORDER BY starts_at", p.id, clinic.id, nowIso());
  const past = db.all("SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? AND status IN ('done','no_show','cancelled') ORDER BY starts_at DESC LIMIT 10", p.id, clinic.id);
  res.send(patientPage(req, {
    title: 'Visits', tab: 'appointments',
    body: html`${whoSwitch(req, p, '/p/appointments')}<h1>Visits</h1>
      <section class="stack" style="margin-top:14px"><p class="label">Upcoming</p>${up.length ? up.map((a) => html`<div class="panel"><p class="big-time">${showDateTime(a.starts_at)}</p><p class="muted">${a.reason || 'Visit'}</p>
        <form method="post" action="/p/appointments/${a.id}/cancel" class="row" style="margin-top:12px" data-confirm="Cancel this visit? The clinic will help you pick a new time."><input type="hidden" name="who" value="${p.id}"><button class="btn danger" type="submit">Cancel or reschedule</button></form></div>`)
        : empty('No upcoming visits', html`<a href="/c/${clinic.slug}/book">Book a visit</a>`)}</section>
      <section class="stack" style="margin-top:24px"><p class="label">Earlier</p>${past.length ? html`<ul class="list">${past.map((a) => html`<li><span>${showDateYear(a.starts_at)}<br><span class="small muted">${a.reason || 'Visit'}</span></span>${statusChip(a.status)}</li>`)}</ul>` : html`<p class="muted">Nothing yet.</p>`}</section>`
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

/* ---------- records ---------- */
router.get('/records', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  audit({ clinicId: clinic.id, ...pActor(req), action: 'records.view', entity: 'patient', entityId: p.id });
  const docs = db.all('SELECT * FROM documents WHERE patient_id = ? AND clinic_id = ? AND shared = 1 ORDER BY created_at DESC', p.id, clinic.id);
  const label = { prescription: 'Prescription', xray: 'X-ray', report: 'Report', note: 'Note' };
  res.send(patientPage(req, {
    title: 'Records', tab: 'records',
    body: html`${whoSwitch(req, p, '/p/records')}<h1>Records</h1><p class="muted">Shared by ${clinic.name}.</p>
      <div class="stack" style="margin-top:14px">${docs.length ? docs.map((d) => html`<article class="panel"><div class="row between"><strong>${d.title}</strong>${chip(label[d.kind])}</div><p class="small muted">${showDateYear(d.created_at)}</p>
        ${d.body ? html`<p style="margin-top:10px;white-space:pre-wrap">${d.body}</p>` : ''}${d.path ? html`<p style="margin-top:12px"><a class="btn" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">Open file</a></p>` : ''}</article>`)
        : empty('No records yet', 'Prescriptions and X-rays your clinic shares will appear here.')}</div>`
  }));
});

/* ---------- privacy and data ---------- */
router.get('/privacy', (req, res) => {
  const p = who(req);
  const clinic = D.getClinic(p.clinic_id);
  const pending = db.get("SELECT 1 FROM tasks WHERE clinic_id = ? AND patient_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL", clinic.id, p.id);
  res.send(patientPage(req, {
    title: 'Privacy', tab: 'privacy',
    body: html`${whoSwitch(req, p, '/p/privacy')}<h1>Your data</h1><p class="muted">${clinic.name} holds your details to care for you. Svastha One processes them for the clinic.</p>
      <section class="panel stack"><div class="row between"><div><strong>WhatsApp messages</strong><div class="small muted">Reminders and follow-ups about your care.</div></div>${p.opt_in ? chip('On', 'ok') : chip('Off')}</div>
        <form method="post" action="/p/consent"><input type="hidden" name="who" value="${p.id}"><input type="hidden" name="on" value="${p.opt_in ? '0' : '1'}"><button class="btn ${p.opt_in ? 'quiet' : 'primary'}" type="submit">${p.opt_in ? 'Turn off WhatsApp messages' : 'Turn on WhatsApp messages'}</button></form></section>
      <section class="panel stack"><strong>Download my data</strong><p class="small muted">Everything the clinic holds about you in one file.</p><a class="btn" href="/p/export.json?who=${p.id}">Download</a></section>
      <section class="panel stack"><strong>Delete my data</strong><p class="small muted">Send a deletion request to ${clinic.name}. The clinic reviews it. Some records may have to be kept for a period required by law.</p>
        ${pending ? chip('Request sent', 'warn') : html`<form method="post" action="/p/erasure" data-confirm="Ask ${clinic.name} to delete your data?"><input type="hidden" name="who" value="${p.id}"><button class="btn danger" type="submit">Request deletion</button></form>`}</section>
      <form method="post" action="/p/logout" data-clear-cache style="margin-top:24px"><button class="btn quiet" type="submit">Sign out</button></form>`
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
