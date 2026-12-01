import { config } from '../../config.js';
import * as db from '../../db.js';
import { id } from '../ids.js';
import { nowIso, monthKey } from '../dates.js';
import { renderTemplate } from '../templates.js';
import { consoleProvider } from './console.js';
import { bspProvider } from './bsp.js';

const providers = { console: consoleProvider, bsp: bspProvider };
export const provider = () => providers[config.whatsapp.provider] || consoleProvider;

/** Messages sent by a clinic this calendar month (clinic-local), counted against the plan quota. */
export function usageThisMonth(clinicId) {
  return db.get("SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND direction = 'out' AND status IN ('sent','queued') AND substr(created_at,1,7) = ?",
    clinicId, monthKey())?.n ?? 0;
}

/**
 * Send one templated utility message to a patient.
 * - Refuses (and logs as skipped) when the patient has not opted in.
 * - Idempotent: the same dedupeKey is never sent twice.
 * Returns { sent, reason?, messageId? }.
 */
export async function sendTemplate({ clinic, patient, template, vars = {}, dedupeKey = null, ref = null, mediaUrl = null }) {
  if (dedupeKey && db.get('SELECT id FROM messages WHERE dedupe_key = ?', dedupeKey)) return { sent: false, reason: 'duplicate' };
  if (templatesOff(clinic).includes(template)) return { sent: false, reason: 'template_off' };
  const lang = patient.lang || clinic.default_lang || 'en';
  const body = renderTemplate(template, lang, { name: patient.name.split(' ')[0], clinic: clinic.name, ...vars });
  const mid = id('m_');
  const base = [mid, clinic.id, patient.id, template, lang, body, ref?.type ?? null, ref?.id ?? null, dedupeKey, nowIso()];

  if (!patient.opt_in || patient.deleted_at) {
    db.run("INSERT INTO messages (id, clinic_id, patient_id, direction, template, lang, body, status, ref_type, ref_id, dedupe_key, created_at, error) VALUES (?,?,?,'out',?,?,?,'skipped',?,?,?,?,'no WhatsApp opt-in')", ...base);
    return { sent: false, reason: 'no_opt_in', messageId: mid };
  }
  db.run("INSERT INTO messages (id, clinic_id, patient_id, direction, template, lang, body, status, ref_type, ref_id, dedupe_key, created_at) VALUES (?,?,?,'out',?,?,?,'queued',?,?,?,?)", ...base);
  try {
    const res = await provider().send({ to: patient.phone, body, template, lang, clinic: clinic.name, mediaUrl });
    db.run("UPDATE messages SET status = 'sent', provider_id = ? WHERE id = ?", res.id ?? null, mid);
    return { sent: true, messageId: mid };
  } catch (e) {
    db.run("UPDATE messages SET status = 'failed', error = ? WHERE id = ?", String(e.message).slice(0, 300), mid);
    return { sent: false, reason: 'provider_error', messageId: mid };
  }
}

export const templatesOff = (clinic) => { try { return JSON.parse(clinic.templates_off || '[]'); } catch { return []; } };

/** A message to a staff member who switched it on in their own settings. */
export async function sendStaffMessage(phone, template, vars, lang = 'en') {
  return provider().send({ to: phone, body: renderTemplate(template, lang, vars), template, lang });
}

/** Record an inbound patient message. */
export function logInbound({ clinicId, patientId, body }) {
  const mid = id('m_');
  db.run("INSERT INTO messages (id, clinic_id, patient_id, direction, template, body, status, created_at) VALUES (?,?,?,'in',NULL,?,'received',?)",
    mid, clinicId, patientId, body, nowIso());
  return mid;
}

/** Transactional one-time codes. Not tied to a clinic and not logged with the code in production. */
export async function sendOtp(phone, code, lang = 'en') {
  const body = renderTemplate('otp', lang, { code });
  return provider().send({ to: phone, body, template: 'otp', lang, clinic: 'Svastha One', secret: true });
}
