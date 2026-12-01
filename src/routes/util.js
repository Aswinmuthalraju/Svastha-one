import { Router, raw as rawBody } from 'express';
import * as D from '../domain.js';
import { actor } from '../lib/audit.js';
import { localToIso, addDaysDate } from '../lib/dates.js';
import { sameSiteBack } from '../middleware.js';

export const by = (req) => ({ actor: actor(req), source: 'front_desk' });
export const back = (req, fallback = '/app') => sameSiteBack(req) || fallback;
export const dayRange = (date) => [localToIso(date, '00:00'), localToIso(addDaysDate(date, 1), '00:00')];
export function num(v, min, max, label) {
  const n = Math.floor(Number(v));
  if (v === '' || !Number.isFinite(n) || n < min || n > max) throw new D.UserError(`${label} must be between ${min} and ${max}.`);
  return n;
}
export const text = (v, max = 120) => String(v ?? '').trim().slice(0, max);
export function loadPatient(req, pid = req.params.id) {
  const p = D.getPatient(req.staff.clinic.id, pid);
  if (!p) throw new D.UserError('Patient not found.', 404);
  return p;
}
/** Raw file body for uploads, with the size limit used across the app. */
export const upload = rawBody({ type: () => true, limit: '10mb' });
export function uploadedFile(req) {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new D.UserError('Choose a file.');
  return req.body;
}
export const headerText = (req, name, fallback) => { try { return decodeURIComponent(String(req.get(name) || '')).slice(0, 120) || fallback; } catch { return fallback; } };
export { Router };
