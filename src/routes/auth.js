import { config } from '../config.js';
import { Router } from 'express';
import { html } from '../lib/html.js';
import * as db from '../db.js';
import { authPage } from '../views/layout.js';
import { createSession, destroySession, cookieOpts, verifyPassword, hashPassword, rateLimit, STAFF_COOKIE } from '../lib/auth.js';
import { UserError } from '../domain.js';
import { audit } from '../lib/audit.js';
import { homeFor } from '../lib/roles.js';

export const router = Router();
const DUMMY = hashPassword('not-a-real-password');
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])/.test(n) ? n : '/app');
const readLastUser = (req) => { try { return req.cookies.sv_last_user ? JSON.parse(req.cookies.sv_last_user) : null; } catch { return null; } };

router.get('/login', (req, res) => {
  if (req.staff) return res.redirect(homeFor(req.staff.role));
  const err = req.flash?.type === 'error' ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : '';
  const last = req.query.switch ? null : readLastUser(req);
  const prefill = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : (last?.email || '');
  res.send(authPage({
    title: 'Sign in', lang: req.lang,
    body: html`<div class="panel stack"><h1>${req.t('Sign in')}</h1>
      ${last && prefill === last.email ? html`<p class="muted">${req.t('Welcome back, ')}<strong>${last.name}</strong>. <a href="/login?switch=1">${req.t('Use another account')}</a></p>`
        : html`<p class="muted">${req.t('Sign in to your account to open your workspace.')}</p>`}${err}
      <form method="post" action="/login" class="stack">
        <input type="hidden" name="next" value="${safeNext(req.query.next)}">
        <div class="field"><label for="email">${req.t('Email')}</label><input id="email" name="email" type="email" value="${prefill}" autocomplete="username" required ${prefill ? '' : 'autofocus'}></div>
        <div class="field"><label for="pw">${req.t('Password')}</label><input id="pw" name="password" type="password" autocomplete="current-password" required ${prefill ? 'autofocus' : ''}></div>
        <button class="btn primary block" type="submit">${req.t('Sign in')}</button>
      </form><p class="small muted">Forgot your password? Ask your clinic admin or owner to reset it.</p></div>`
  }));
});

router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!rateLimit(`login:${req.ip}:${email}`, 8, 15 * 60e3)) throw new UserError('Too many attempts. Wait a few minutes and try again.', 429);
  const user = db.get('SELECT * FROM users WHERE email = ?', email);
  const ok = verifyPassword(String(req.body.password || ''), user ? user.password_hash : DUMMY) && !!user;
  if (!ok) { audit({ action: 'login.fail', meta: { email } }); throw new UserError('That email and password do not match.', 401); }
  const m = db.get('SELECT m.clinic_id, m.role FROM memberships m JOIN clinics c ON c.id = m.clinic_id WHERE m.user_id = ? AND m.active = 1 ORDER BY c.created_at, c.rowid LIMIT 1', user.id);
  if (!m) throw new UserError('Your account is not linked to a clinic. Ask your clinic owner.', 403);
  const s = createSession({ kind: 'staff', userId: user.id, clinicId: m.clinic_id });
  res.cookie(STAFF_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  audit({ clinicId: m.clinic_id, actorType: 'staff', actorId: user.id, action: 'login' });
  res.cookie('sv_clinic', m.clinic_id, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  res.cookie('sv_last_user', JSON.stringify({ name: user.name, email: user.email, clinicId: m.clinic_id }), { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  const next = safeNext(req.body.next);
  res.redirect(next === '/app' ? homeFor(m.role) : next);
});

router.post('/logout', (req, res) => {
  destroySession(req.cookies[STAFF_COOKIE]);
  res.clearCookie(STAFF_COOKIE, { path: '/' });
  res.redirect('/');
});

router.post('/forget-user', (_req, res) => {
  res.clearCookie('sv_last_user', { path: '/' });
  res.redirect('/');
});

router.post('/app/switch', (req, res) => {
  if (!req.staff) return res.redirect('/login');
  const m = req.staff.memberships.find((x) => x.clinic_id === req.body.clinicId);
  if (!m) throw new UserError('You do not have access to that clinic.', 403);
  db.run('UPDATE sessions SET clinic_id = ? WHERE id = ?', m.clinic_id, req.staff.session.id);
  res.cookie('sv_clinic', m.clinic_id, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  res.redirect(homeFor(m.role));
});
