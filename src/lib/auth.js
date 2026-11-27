import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { config } from '../config.js';
import * as db from '../db.js';
import { token } from './ids.js';
import { nowIso, addHours } from './dates.js';

/* ---------- passwords ---------- */
export function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
export function verifyPassword(pw, stored) {
  const [alg, s, h] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expect = Buffer.from(h, 'base64');
  const got = scryptSync(pw, Buffer.from(s, 'base64'), expect.length);
  return timingSafeEqual(expect, got);
}
export const hmac = (v) => createHmac('sha256', config.sessionSecret).update(String(v)).digest('base64url');
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/* ---------- sessions (opaque id in a signed cookie, state in the database) ---------- */
export const STAFF_COOKIE = 'sv_staff';
export const PATIENT_COOKIE = 'sv_patient';

export function createSession({ kind, userId = null, phone = null, clinicId = null, hours }) {
  const life = hours ?? (kind === 'staff' ? 12 : 24 * 30);
  const sid = token(24);
  db.run('INSERT INTO sessions (id, kind, user_id, phone, clinic_id, expires_at, created_at) VALUES (?,?,?,?,?,?,?)',
    sid, kind, userId, phone, clinicId, addHours(nowIso(), life), nowIso());
  return { value: `${sid}.${hmac(sid)}`, maxAgeSec: life * 3600 };
}
export function readSession(cookieValue, kind) {
  if (!cookieValue) return null;
  const [sid, sig] = String(cookieValue).split('.');
  if (!sid || !sig || !safeEqual(hmac(sid), sig)) return null;
  const s = db.get('SELECT * FROM sessions WHERE id = ? AND kind = ?', sid, kind);
  if (!s || s.expires_at < nowIso()) return null;
  return s;
}
export function destroySession(cookieValue) {
  const sid = String(cookieValue || '').split('.')[0];
  if (sid) db.run('DELETE FROM sessions WHERE id = ?', sid);
}
export function purgeExpiredSessions() { db.run('DELETE FROM sessions WHERE expires_at < ?', nowIso()); }

export function cookieOpts(maxAgeSec) {
  return { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: maxAgeSec * 1000 };
}

/* ---------- roles ---------- */
export const ROLES = {
  owner: ['*'],
  dentist: ['patients', 'treatments', 'appointments', 'queue', 'records', 'calls', 'content', 'reports'],
  front_desk: ['patients', 'appointments', 'queue', 'calls', 'treatments', 'messages']
};
export function can(role, perm) {
  const p = ROLES[role] || [];
  return p.includes('*') || p.includes(perm);
}

/* ---------- simple in-memory rate limiter ---------- */
const hits = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
  return true;
}
export const resetRateLimits = () => hits.clear();

/* ---------- signed, expiring file links ---------- */
export function signFileLink(docId, minutes = 10) {
  const exp = Math.floor(Date.now() / 1000) + minutes * 60;
  return `/files/${docId}?exp=${exp}&sig=${hmac(`${docId}.${exp}`)}`;
}
export function verifyFileLink(docId, exp, sig) {
  return Number(exp) > Date.now() / 1000 && safeEqual(hmac(`${docId}.${exp}`), sig || '');
}
