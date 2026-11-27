import * as db from './db.js';
import { config } from './config.js';
import { readSession, STAFF_COOKIE, PATIENT_COOKIE, can } from './lib/auth.js';
import { UserError } from './domain.js';
import { html } from './lib/html.js';
import { authPage } from './views/layout.js';

export function security(req, res, next) {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
  });
  if (config.isProd) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

export function cookies(req, _res, next) {
  req.cookies = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { req.cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore bad cookie */ } }
  }
  next();
}

/** Reject cross-site form posts. SameSite=Lax cookies are the first line; this is the second. */
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path.startsWith('/webhooks/')) return next();
  const site = req.get('sec-fetch-site');
  if (site) return site === 'same-origin' || site === 'none' ? next() : res.status(403).type('text').send('Cross-site request blocked');
  const origin = req.get('origin');
  if (!origin) return next();
  try { if (new URL(origin).host === req.get('host')) return next(); } catch { /* fall through */ }
  return res.status(403).type('text').send('Cross-site request blocked');
}

/** One-shot flash message carried in a short-lived cookie. */
export function flash(req, res, next) {
  const raw = req.cookies.sv_flash;
  if (raw) {
    try { req.flash = JSON.parse(raw); } catch { /* ignore */ }
    res.clearCookie('sv_flash', { path: '/' });
  }
  res.flash = (msg, type = 'ok') => res.cookie('sv_flash', JSON.stringify({ msg, type }), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 20_000 });
  next();
}

/* ---------- staff auth ---------- */
export function loadStaff(req, res, next) {
  const s = readSession(req.cookies[STAFF_COOKIE], 'staff');
  if (!s) return next();
  const user = db.get('SELECT id, email, name FROM users WHERE id = ?', s.user_id);
  if (!user) return next();
  const memberships = db.all(
    `SELECT m.*, c.name AS clinic_name FROM memberships m JOIN clinics c ON c.id = m.clinic_id WHERE m.user_id = ? AND m.active = 1 ORDER BY c.name`, user.id);
  if (!memberships.length) return next();
  const current = memberships.find((m) => m.clinic_id === s.clinic_id) || memberships[0];
  req.staff = { user, memberships, role: current.role, membership: current, clinic: db.get('SELECT * FROM clinics WHERE id = ?', current.clinic_id), session: s };
  next();
}
export function requireStaff(req, res, next) {
  if (req.staff) return next();
  if (req.method === 'GET') return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  return res.status(401).send('Please sign in again.');
}
/** Route guard: the signed-in role must hold this permission. */
export const guard = (perm, plan) => (req, res, next) => {
  if (!can(req.staff.role, perm)) return next(new UserError('Your role cannot open this page.', 403));
  if (plan) {
    const rank = { starter: 1, growth: 2, multi: 3 };
    if (rank[req.staff.clinic.plan] < rank[plan]) return next(new UserError(`This feature is part of the ${plan === 'growth' ? 'Growth' : 'Multi-Location'} plan.`, 402));
  }
  next();
};

/* ---------- patient auth ---------- */
export function loadPatient(req, res, next) {
  const s = readSession(req.cookies[PATIENT_COOKIE], 'patient');
  if (!s) return next();
  const rows = db.all(
    `SELECT p.*, c.name AS clinic_name, c.slug AS clinic_slug FROM patients p JOIN clinics c ON c.id = p.clinic_id
     WHERE p.phone = ? AND p.deleted_at IS NULL ORDER BY c.name, p.name`, s.phone);
  if (!rows.length) return next();
  const clinics = [...new Map(rows.map((r) => [r.clinic_id, { id: r.clinic_id, name: r.clinic_name, slug: r.clinic_slug }])).values()];
  const clinic = clinics.find((c) => c.id === s.clinic_id) || clinics[0];
  req.patientSession = s;
  req.patientClinics = clinics;
  req.patientClinic = clinic;
  req.family = rows.filter((r) => r.clinic_id === clinic.id);
  next();
}
export function requirePatient(req, res, next) {
  if (req.patientSession) return next();
  return res.redirect('/p/login');
}

/* ---------- errors ---------- */
/** The page the form was posted from, only if it is on this site. */
export function sameSiteBack(req) {
  const ref = req.get('referer');
  if (!ref) return null;
  try { const u = new URL(ref); return u.host === req.get('host') ? u.pathname + u.search : null; } catch { return null; }
}
export function notFound(req, res) {
  res.status(404).send(authPage({ title: 'Not found', body: html`<div class="panel stack"><h1>Page not found</h1><p class="muted">The page you asked for does not exist.</p><p><a href="/">Go home</a></p></div>` }));
}
export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  const msg = err.expose ? err.message : 'Something went wrong on our side. Please try again.';
  if (req.method !== 'GET' && status < 500 && status !== 403 && status !== 402) {
    res.flash?.(msg, 'error');
    const selfGet = /^\/(login|signup|p\/login|c\/[^/]+\/book)$/.test(req.path);
    const fallback = selfGet ? req.originalUrl : req.path.startsWith('/p') ? '/p' : req.staff ? '/app' : '/login';
    return res.redirect(sameSiteBack(req) || fallback);
  }
  res.status(status).send(authPage({ title: 'Problem', body: html`<div class="panel stack"><h1>${status === 403 || status === 402 ? 'Not available' : 'Something went wrong'}</h1><p class="muted">${msg}</p><p><a href="/" data-back>Go back</a></p></div>` }));
}
