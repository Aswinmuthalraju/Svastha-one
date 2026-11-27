import { Router } from 'express';
import { html } from '../lib/html.js';
import * as db from '../db.js';
import { config } from '../config.js';
import { authPage } from '../views/layout.js';
import { createSession, destroySession, cookieOpts, verifyPassword, hashPassword, rateLimit, STAFF_COOKIE } from '../lib/auth.js';
import { createUser, createClinic } from '../bootstrap.js';
import { UserError } from '../domain.js';
import { audit } from '../lib/audit.js';
import { normalizePhone } from '../lib/phone.js';

export const router = Router();
const DUMMY = hashPassword('not-a-real-password');
const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)/.test(n) ? n : '/app');

router.get('/login', (req, res) => {
  if (req.staff) return res.redirect('/app');
  const err = req.flash?.type === 'error' ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : '';
  res.send(authPage({
    title: 'Sign in',
    body: html`<div class="panel stack"><h1>Sign in</h1><p class="muted">Clinic staff. Patients sign in at <a href="/p/login">the patient app</a>.</p>${err}
      <form method="post" action="/login" class="stack">
        <input type="hidden" name="next" value="${safeNext(req.query.next)}">
        <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required autofocus></div>
        <div class="field"><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn primary block" type="submit">Sign in</button>
      </form>
      ${config.signupOpen ? html`<p class="small muted">New clinic? <a href="/signup">Create an account</a></p>` : ''}</div>`
  }));
});

router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!rateLimit(`login:${req.ip}:${email}`, 8, 15 * 60e3)) throw new UserError('Too many attempts. Wait a few minutes and try again.', 429);
  const user = db.get('SELECT * FROM users WHERE email = ?', email);
  const ok = verifyPassword(String(req.body.password || ''), user ? user.password_hash : DUMMY) && !!user;
  if (!ok) { audit({ action: 'login.fail', meta: { email } }); throw new UserError('That email and password do not match.', 401); }
  const m = db.get('SELECT m.clinic_id FROM memberships m JOIN clinics c ON c.id = m.clinic_id WHERE m.user_id = ? AND m.active = 1 ORDER BY c.created_at, c.rowid LIMIT 1', user.id);
  if (!m) throw new UserError('Your account is not linked to a clinic. Ask your clinic owner.', 403);
  const s = createSession({ kind: 'staff', userId: user.id, clinicId: m.clinic_id });
  res.cookie(STAFF_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  audit({ clinicId: m.clinic_id, actorType: 'staff', actorId: user.id, action: 'login' });
  res.redirect(safeNext(req.body.next));
});

router.post('/logout', (req, res) => {
  destroySession(req.cookies[STAFF_COOKIE]);
  res.clearCookie(STAFF_COOKIE, { path: '/' });
  res.redirect('/login');
});

router.get('/signup', (req, res) => {
  if (!config.signupOpen) return res.status(404).send(authPage({ title: 'Closed', body: html`<div class="panel"><h1>Sign-ups are closed</h1><p class="muted">We onboard clinics personally during the pilot. Ask your contact at Svastha One.</p></div>` }));
  res.send(authPage({
    title: 'Create your clinic',
    body: html`<div class="panel stack"><h1>Create your clinic</h1><p class="muted">Set up in a few minutes. Flat monthly fee, no commission.</p>
      <form method="post" action="/signup" class="stack">
        <div class="field"><label for="n">Your name</label><input id="n" name="name" required autocomplete="name"></div>
        <div class="field"><label for="e">Email</label><input id="e" name="email" type="email" required autocomplete="username"></div>
        <div class="field"><label for="p">Password <span class="opt">at least 8 characters</span></label><input id="p" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        <div class="field"><label for="c">Clinic name</label><input id="c" name="clinic" required></div>
        <div class="form-grid"><div class="field"><label for="ci">City</label><input id="ci" name="city" required></div><div class="field"><label for="ph">Clinic phone</label><input id="ph" name="phone" inputmode="tel" required></div></div>
        <label class="check"><input type="checkbox" name="terms" required> <span>I agree to the <a href="/terms" target="_blank">terms</a> and <a href="/privacy" target="_blank">privacy notice</a>. I understand Svastha One processes patient data on my clinic's behalf.</span></label>
        <button class="btn primary block" type="submit">Create clinic</button>
      </form></div>`
  }));
});

router.post('/signup', (req, res) => {
  if (!config.signupOpen) throw new UserError('Sign-ups are closed.', 403);
  if (!rateLimit(`signup:${req.ip}`, 5, 3600e3)) throw new UserError('Too many sign-ups from this address.', 429);
  const b = req.body;
  if (!b.terms) throw new UserError('Accept the terms to continue.');
  const phone = normalizePhone(b.phone);
  if (!phone) throw new UserError('Enter a valid clinic mobile number.');
  const out = db.tx(() => {
    const uid = createUser({ name: b.name, email: b.email, password: b.password });
    const c = createClinic({ name: String(b.clinic).trim(), city: String(b.city).trim(), phone, ownerUserId: uid });
    return { uid, ...c };
  });
  const s = createSession({ kind: 'staff', userId: out.uid, clinicId: out.clinicId });
  res.cookie(STAFF_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  audit({ clinicId: out.clinicId, actorType: 'staff', actorId: out.uid, action: 'clinic.signup' });
  res.flash('Clinic created. Start by adding your dentist details in Team, then your first patient.');
  res.redirect('/app');
});

router.post('/app/switch', (req, res) => {
  if (!req.staff) return res.redirect('/login');
  const m = req.staff.memberships.find((x) => x.clinic_id === req.body.clinicId);
  if (!m) throw new UserError('You do not have access to that clinic.', 403);
  db.run('UPDATE sessions SET clinic_id = ? WHERE id = ?', m.clinic_id, req.staff.session.id);
  res.redirect('/app');
});
