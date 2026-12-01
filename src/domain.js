/**
 * Domain logic. Every function takes the clinic (or clinicId) first and scopes every query by
 * clinic_id, so one clinic can never read or change another clinic's rows.
 */
import { config } from './config.js';
import * as db from './db.js';
import { id } from './lib/ids.js';
import { normalizePhone } from './lib/phone.js';
import { audit } from './lib/audit.js';
import {
  nowIso, addMs, addDays, localDate, localTime, localToIso, weekday, addMonthsDate, addDaysDate
} from './lib/dates.js';
import { sendTemplate, logInbound } from './lib/whatsapp/index.js';
import { planAllows } from './lib/roles.js';
import { removeFile } from './lib/files.js';
import { answerEnquiry } from './services/receptionist.js';

export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; this.expose = true; }
}
const need = (cond, msg, status) => { if (!cond) throw new UserError(msg, status); };

/* ---------- lookups ---------- */
export const getClinic = (clinicId) => db.get('SELECT * FROM clinics WHERE id = ?', clinicId);
export const getClinicBySlug = (slug) => db.get('SELECT * FROM clinics WHERE slug = ?', slug);
export const getPatient = (clinicId, patientId) =>
  db.get('SELECT * FROM patients WHERE id = ? AND clinic_id = ? AND deleted_at IS NULL', patientId, clinicId);
export const bookingLink = (clinic) => `${config.baseUrl}/c/${clinic.slug}/book`;
export const patientAppLink = () => `${config.patientPortalUrl}/p`;
export const clinicHours = (clinic) => { try { return JSON.parse(clinic.hours_json || '{}'); } catch { return {}; } };
/** Everyone who treats patients: dentists, and owners who are also dentists. */
export const dentists = (clinicId) => db.all(
  `SELECT u.id, u.name, m.council_reg, m.qualification FROM memberships m JOIN users u ON u.id = m.user_id
   WHERE m.clinic_id = ? AND (m.role = 'dentist' OR (m.role = 'owner' AND m.is_dentist = 1)) AND m.active = 1 ORDER BY u.name`, clinicId);
export const isClinicDentist = (clinicId, userId) => dentists(clinicId).some((d) => d.id === userId);

/* ---------- patients ---------- */
export function createPatient(clinic, input, by = {}) {
  const name = String(input.name || '').trim();
  need(name.length >= 2, 'Enter the patient\'s name.');
  const phone = normalizePhone(input.phone);
  need(phone, 'Enter a valid 10-digit Indian mobile number.');
  const lang = ['en', 'hi', 'ta'].includes(input.lang) ? input.lang : clinic.default_lang;
  const dup = db.get('SELECT id FROM patients WHERE clinic_id = ? AND phone = ? AND lower(name) = lower(?) AND deleted_at IS NULL', clinic.id, phone, name);
  need(!dup, 'A patient with this name and phone already exists.');
  const sibling = db.get('SELECT household_id, id FROM patients WHERE clinic_id = ? AND phone = ? AND deleted_at IS NULL LIMIT 1', clinic.id, phone);
  const pid = id('pt_');
  let household = sibling?.household_id;
  db.tx(() => {
    if (sibling && !household) { household = id('hh_'); db.run('UPDATE patients SET household_id = ? WHERE id = ?', household, sibling.id); }
    const optIn = input.optIn ? 1 : 0;
    db.run('INSERT INTO patients (id, clinic_id, name, phone, lang, dob, household_id, notes, opt_in, opt_in_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      pid, clinic.id, name, phone, lang, input.dob || null, household ?? null, input.notes || null, optIn, optIn ? nowIso() : null, nowIso());
    db.run('INSERT INTO consents (id, clinic_id, patient_id, purpose, granted, source, created_at) VALUES (?,?,?,?,?,?,?)',
      id('c_'), clinic.id, pid, 'care_records', 1, by.source || 'front_desk', nowIso());
    if (optIn) db.run('INSERT INTO consents (id, clinic_id, patient_id, purpose, granted, source, created_at) VALUES (?,?,?,?,?,?,?)',
      id('c_'), clinic.id, pid, 'whatsapp_messages', 1, by.source || 'front_desk', nowIso());
    audit({ clinicId: clinic.id, ...by.actor, action: 'patient.create', entity: 'patient', entityId: pid });
  });
  return getPatient(clinic.id, pid);
}

export function setOptIn(clinic, patient, on, source = 'front_desk', actorInfo = {}) {
  db.tx(() => {
    db.run('UPDATE patients SET opt_in = ?, opt_in_at = ? WHERE id = ? AND clinic_id = ?', on ? 1 : 0, on ? nowIso() : null, patient.id, clinic.id);
    db.run('INSERT INTO consents (id, clinic_id, patient_id, purpose, granted, source, created_at) VALUES (?,?,?,?,?,?,?)',
      id('c_'), clinic.id, patient.id, 'whatsapp_messages', on ? 1 : 0, source, nowIso());
    audit({ clinicId: clinic.id, ...actorInfo, action: on ? 'consent.whatsapp.grant' : 'consent.whatsapp.withdraw', entity: 'patient', entityId: patient.id });
  });
}

export function searchPatients(clinicId, q = '', limit = 100) {
  const term = `%${q.trim().toLowerCase()}%`;
  return db.all(
    `SELECT p.*, (SELECT COUNT(*) FROM treatments t WHERE t.patient_id = p.id AND t.status = 'active') AS active_treatments
     FROM patients p WHERE p.clinic_id = ? AND p.deleted_at IS NULL AND (lower(p.name) LIKE ? OR p.phone LIKE ?)
     ORDER BY p.name LIMIT ?`, clinicId, term, term, limit);
}

/* ---------- availability and booking ---------- */
const ACTIVE = "('booked','arrived','in_consult','done')";

export function availableSlots(clinic, date, dentistId = null, now = nowIso()) {
  const hours = clinicHours(clinic)[String(weekday(date))];
  if (!hours) return [];
  const [open, close] = hours;
  const step = clinic.slot_minutes * 60e3;
  const first = new Date(localToIso(date, open)).getTime();
  const last = new Date(localToIso(date, close)).getTime();
  const capacity = dentistId ? 1 : Math.max(1, dentists(clinic.id).length);
  const booked = db.all(`SELECT starts_at, ends_at, dentist_id FROM appointments WHERE clinic_id = ? AND status IN ${ACTIVE}
                         AND starts_at < ? AND ends_at > ?`, clinic.id, new Date(last).toISOString(), new Date(first).toISOString());
  const out = [];
  for (let t = first; t + step <= last; t += step) {
    const s = new Date(t).toISOString(), e = new Date(t + step).toISOString();
    if (s <= now) continue;
    const overlap = booked.filter((b) => b.starts_at < e && b.ends_at > s && (!dentistId || b.dentist_id === dentistId));
    if (overlap.length < capacity) out.push({ startsAt: s, label: localTime(s) });
  }
  return out;
}

export function bookAppointment(clinic, patient, { startsAt, reason = null, source = 'front_desk', dentistId = null, sittingId = null }, by = {}) {
  need(startsAt && !Number.isNaN(new Date(startsAt).getTime()), 'Choose a time.');
  const start = new Date(startsAt).toISOString();
  need(start > nowIso() || source === 'front_desk', 'That time has already passed.');
  const free = availableSlots(clinic, localDate(start), dentistId, source === 'front_desk' ? '1970-01-01T00:00:00Z' : nowIso())
    .some((s) => s.startsAt === start);
  need(free, 'That slot is no longer available. Pick another time.', 409);
  need(!dentistId || isClinicDentist(clinic.id, dentistId), 'Choose a dentist of this clinic.');
  const aid = id('ap_');
  db.tx(() => {
    db.run('INSERT INTO appointments (id, clinic_id, patient_id, dentist_id, sitting_id, starts_at, ends_at, reason, source, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      aid, clinic.id, patient.id, dentistId, sittingId, start, addMs(start, clinic.slot_minutes * 60e3), reason, source, nowIso());
    db.run("UPDATE recalls SET status = 'booked' WHERE clinic_id = ? AND patient_id = ? AND status IN ('nudged','lapsed')", clinic.id, patient.id);
    db.run("UPDATE tasks SET resolved_at = ?, outcome = 'rebooked' WHERE clinic_id = ? AND patient_id = ? AND resolved_at IS NULL AND kind IN ('lapsed_recall','reschedule')",
      nowIso(), clinic.id, patient.id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'appointment.book', entity: 'appointment', entityId: aid, meta: { source } });
  });
  return db.get('SELECT * FROM appointments WHERE id = ?', aid);
}

export async function bookAndConfirm(clinic, patient, input, by) {
  const appt = bookAppointment(clinic, patient, input, by);
  if (!input.sittingId) {
    await sendTemplate({ clinic, patient, template: 'appt_confirmation', vars: { when: whenText(appt.starts_at), link: patientAppLink() },
      dedupeKey: `appt_confirm:${appt.id}`, ref: { type: 'appointment', id: appt.id } });
  }
  return appt;
}

export const whenText = (iso) => `${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso))}`;

export function cancelAppointment(clinic, apptId, by = {}) {
  db.tx(() => {
    const a = db.get("SELECT * FROM appointments WHERE id = ? AND clinic_id = ? AND status = 'booked'", apptId, clinic.id);
    need(a, 'Only upcoming appointments can be cancelled.');
    db.run("UPDATE appointments SET status = 'cancelled' WHERE id = ?", a.id);
    // Without this the sitting keeps its date: a reminder goes out and it is later counted as missed.
    if (a.sitting_id) db.run("UPDATE sittings SET status = 'unscheduled', scheduled_at = NULL, reminder_sent_at = NULL, reply = NULL, flagged_at = COALESCE(flagged_at, ?) WHERE id = ? AND status != 'done'", nowIso(), a.sitting_id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'appointment.cancel', entity: 'appointment', entityId: apptId });
  });
}

/* ---------- treatments and sittings ---------- */
export function createTreatment(clinic, patient, { name, totalSittings, feePerSitting = 0, dentistId = null }, by = {}) {
  need(!dentistId || isClinicDentist(clinic.id, dentistId), 'Choose a dentist of this clinic.');
  name = String(name || '').trim();
  need(name, 'Enter the treatment name.');
  const total = Math.floor(Number(totalSittings));
  need(total >= 1 && total <= 24, 'Sittings must be between 1 and 24.');
  const fee = Math.max(0, Math.floor(Number(feePerSitting) || 0));
  const tid = id('tr_');
  db.tx(() => {
    db.run('INSERT INTO treatments (id, clinic_id, patient_id, dentist_id, name, total_sittings, fee_per_sitting, created_at) VALUES (?,?,?,?,?,?,?,?)',
      tid, clinic.id, patient.id, dentistId, name, total, fee, nowIso());
    for (let i = 1; i <= total; i++)
      db.run('INSERT INTO sittings (id, clinic_id, treatment_id, patient_id, seq) VALUES (?,?,?,?,?)', id('si_'), clinic.id, tid, patient.id, i);
    audit({ clinicId: clinic.id, ...by.actor, action: 'treatment.create', entity: 'treatment', entityId: tid });
  });
  return tid;
}

/** Put a sitting on the calendar: creates the linked appointment and arms the reminder. */
export function scheduleSitting(clinic, sittingId, startsAt, by = {}) {
  const s = db.get('SELECT * FROM sittings WHERE id = ? AND clinic_id = ?', sittingId, clinic.id);
  need(s, 'Sitting not found.', 404);
  need(s.status !== 'done', 'That sitting is already done.');
  const patient = getPatient(clinic.id, s.patient_id);
  const t = db.get('SELECT * FROM treatments WHERE id = ?', s.treatment_id);
  db.tx(() => {
    db.run("UPDATE appointments SET status = 'cancelled' WHERE sitting_id = ? AND clinic_id = ? AND status = 'booked'", s.id, clinic.id);
    const appt = bookAppointment(clinic, patient, { startsAt, reason: `${t.name}, sitting ${s.seq} of ${t.total_sittings}`, dentistId: t.dentist_id, sittingId: s.id, source: by.source || 'front_desk' }, by);
    db.run("UPDATE sittings SET scheduled_at = ?, status = 'scheduled', reminder_sent_at = NULL, reply = NULL WHERE id = ?", appt.starts_at, s.id);
    db.run("UPDATE tasks SET resolved_at = ?, outcome = 'rescheduled' WHERE clinic_id = ? AND ref_type = 'sitting' AND ref_id = ? AND resolved_at IS NULL", nowIso(), clinic.id, s.id);
  });
}

export function markSittingDone(clinic, sittingId, by = {}) {
  const s = db.get('SELECT * FROM sittings WHERE id = ? AND clinic_id = ?', sittingId, clinic.id);
  need(s, 'Sitting not found.', 404);
  if (s.status === 'done') return { nextSitting: null };
  const t = db.get('SELECT * FROM treatments WHERE id = ?', s.treatment_id);
  let next = null;
  db.tx(() => {
    db.run("UPDATE sittings SET status = 'done', done_at = ? WHERE id = ?", nowIso(), s.id);
    db.run("UPDATE tasks SET resolved_at = ?, outcome = 'attended' WHERE clinic_id = ? AND ref_type = 'sitting' AND ref_id = ? AND resolved_at IS NULL", nowIso(), clinic.id, s.id);
    // A sitting that had slipped (no reply, missed, asked to move) and still got done is recovered revenue.
    if (s.flagged_at && t.fee_per_sitting > 0)
      db.run('INSERT INTO recoveries (id, clinic_id, patient_id, kind, amount, ref_id, created_at) VALUES (?,?,?,?,?,?,?)',
        id('rc_'), clinic.id, s.patient_id, 'sitting', t.fee_per_sitting, s.id, nowIso());
    const left = db.get("SELECT COUNT(*) AS n FROM sittings WHERE treatment_id = ? AND status != 'done'", t.id).n;
    if (left === 0) db.run("UPDATE treatments SET status = 'completed', completed_at = ? WHERE id = ?", nowIso(), t.id);
    else next = db.get("SELECT * FROM sittings WHERE treatment_id = ? AND status != 'done' ORDER BY seq LIMIT 1", t.id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'sitting.done', entity: 'sitting', entityId: s.id });
  });
  return { nextSitting: next };
}

/* ---------- visits, queue and recalls ---------- */
export const QUEUE_FLOW = { booked: ['arrived', 'cancelled', 'no_show'], arrived: ['in_consult', 'no_show'], in_consult: ['done'] };
export const NO_SHOW_REASONS = ['No reason known', 'Unreachable', 'Asked to reschedule', 'Unwell', 'Travel or work'];

export function advanceAppointment(clinic, apptId, status, by = {}, { reason = null } = {}) {
  const a = db.get('SELECT * FROM appointments WHERE id = ? AND clinic_id = ?', apptId, clinic.id);
  need(a, 'Appointment not found.', 404);
  need((QUEUE_FLOW[a.status] || []).includes(status), `Cannot move from ${a.status} to ${status}.`);
  let result = {};
  db.tx(() => {
    if (status === 'no_show') recordNoShow(clinic, a, { reason, by });
    else {
      db.run('UPDATE appointments SET status = ?, arrived_at = COALESCE(arrived_at, ?) WHERE id = ?', status, status === 'arrived' ? nowIso() : null, a.id);
      if (status === 'done') result = completeVisit(clinic, a, by);
    }
    audit({ clinicId: clinic.id, ...by.actor, action: `appointment.${status}`, entity: 'appointment', entityId: a.id });
  });
  return result;
}

/** A missed visit: permanent timeline entry, sitting marked missed, and a call to rebook (Retain). */
export function recordNoShow(clinic, appt, { reason = null, by = {}, at = nowIso() } = {}) {
  const note = String(reason || '').trim().slice(0, 120) || null;
  db.run("UPDATE appointments SET status = 'no_show', no_show_reason = ? WHERE id = ?", note, appt.id);
  db.run("INSERT INTO patient_events (id, clinic_id, patient_id, kind, appointment_id, dentist_id, note, created_by, created_at) VALUES (?,?,?,'no_show',?,?,?,?,?)",
    id('ev_'), clinic.id, appt.patient_id, appt.id, appt.dentist_id, note, by.actor?.actorId ?? null, at);
  if (appt.sitting_id)
    db.run("UPDATE sittings SET status = 'missed', flagged_at = COALESCE(flagged_at, ?) WHERE id = ? AND status != 'done'", at, appt.sitting_id);
  openTask(clinic.id, appt.patient_id, 'no_show', appt.sitting_id ? 'sitting' : 'appointment', appt.sitting_id || appt.id,
    `Did not attend${appt.sitting_id ? ' the sitting' : ''}${note ? ` (${note.toLowerCase()})` : ''}. Call to rebook.`);
}
export const noShowCount = (clinicId, patientId) =>
  db.get("SELECT COUNT(*) AS n FROM patient_events WHERE clinic_id = ? AND patient_id = ? AND kind = 'no_show'", clinicId, patientId).n;

function completeVisit(clinic, appt, by) {
  const visitDate = localDate(appt.starts_at);
  db.run('UPDATE patients SET last_visit_on = ? WHERE id = ? AND clinic_id = ?', visitDate, appt.patient_id, clinic.id);
  let next = null;
  if (appt.sitting_id) next = markSittingDone(clinic, appt.sitting_id, by).nextSitting;
  const converted = db.get("SELECT COUNT(*) AS n FROM recalls WHERE clinic_id = ? AND patient_id = ? AND status IN ('nudged','lapsed','booked')", clinic.id, appt.patient_id).n;
  if (converted > 0 && !appt.sitting_id && clinic.fee_recall > 0)
    db.run('INSERT INTO recoveries (id, clinic_id, patient_id, kind, amount, ref_id, created_at) VALUES (?,?,?,?,?,?,?)',
      id('rc_'), clinic.id, appt.patient_id, 'recall', clinic.fee_recall, appt.id, nowIso());
  db.run("UPDATE recalls SET status = 'done' WHERE clinic_id = ? AND patient_id = ? AND status IN ('pending','nudged','lapsed','booked')", clinic.id, appt.patient_id);
  db.run("UPDATE tasks SET resolved_at = ?, outcome = 'attended' WHERE clinic_id = ? AND patient_id = ? AND kind = 'lapsed_recall' AND resolved_at IS NULL", nowIso(), clinic.id, appt.patient_id);
  for (const rule of db.all('SELECT * FROM recall_rules WHERE clinic_id = ? AND active = 1', clinic.id))
    db.run('INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on) VALUES (?,?,?,?,?)',
      id('rl_'), clinic.id, appt.patient_id, rule.id, addMonthsDate(visitDate, rule.interval_months));
  return { nextSitting: next };
}

export function createPostop(clinic, patient, procedure, performedAt = nowIso(), by = {}) {
  need(planAllows(clinic, 'retention'), 'Post-op check-ins are part of the Retain plan.', 402);
  const pid = id('po_');
  db.run('INSERT INTO postops (id, clinic_id, patient_id, procedure, performed_at, due_at) VALUES (?,?,?,?,?,?)',
    pid, clinic.id, patient.id, String(procedure).trim() || 'procedure', performedAt, addMs(performedAt, clinic.postop_hours * 3600e3));
  audit({ clinicId: clinic.id, ...by.actor, action: 'postop.create', entity: 'postop', entityId: pid });
  return pid;
}

/* ---------- tasks (the Call today list) ---------- */
// Core clinics get only requests a patient made themselves. Everything else is follow-up (Retain).
const ALWAYS = ['reschedule', 'erasure_request'];
export function openTask(clinicId, patientId, kind, refType, refId, note) {
  if (!ALWAYS.includes(kind) && !planAllows(getClinic(clinicId), 'retention')) return null;
  // One open call per missed or silent sitting, whichever problem showed up first.
  const same = ['no_reply', 'no_show'].includes(kind) ? "('no_reply','no_show')" : null;
  const exists = db.get(`SELECT id, kind FROM tasks WHERE clinic_id = ? AND ${same ? `kind IN ${same}` : 'kind = ?'} AND ref_type IS ? AND ref_id IS ? AND resolved_at IS NULL`,
    ...(same ? [clinicId, refType, refId] : [clinicId, kind, refType, refId]));
  if (exists) {
    if (kind === 'no_show' && exists.kind === 'no_reply') db.run('UPDATE tasks SET kind = ?, note = ? WHERE id = ?', kind, note, exists.id);
    return exists.id;
  }
  const tid = id('tk_');
  db.run('INSERT INTO tasks (id, clinic_id, patient_id, kind, ref_type, ref_id, note, created_at) VALUES (?,?,?,?,?,?,?,?)',
    tid, clinicId, patientId, kind, refType, refId, note, nowIso());
  return tid;
}
export function resolveTask(clinicId, taskId, outcome, by = {}) {
  const r = db.run('UPDATE tasks SET resolved_at = ?, outcome = ?, resolved_by = ? WHERE id = ? AND clinic_id = ? AND resolved_at IS NULL',
    nowIso(), outcome || 'called', by.actorId ?? null, taskId, clinicId);
  need(r.changes === 1, 'That task is already closed.', 404);
  audit({ clinicId, ...by, action: 'task.resolve', entity: 'task', entityId: taskId, meta: { outcome } });
}
export const openTasks = (clinicId) => db.all(
  `SELECT k.*, p.name AS patient_name, p.phone AS patient_phone, p.opt_in FROM tasks k JOIN patients p ON p.id = k.patient_id
   WHERE k.clinic_id = ? AND k.resolved_at IS NULL AND p.deleted_at IS NULL
   ORDER BY CASE k.kind WHEN 'postop_flag' THEN 0 WHEN 'enquiry' THEN 1 WHEN 'no_show' THEN 2 WHEN 'no_reply' THEN 3 WHEN 'reschedule' THEN 4 WHEN 'erasure_request' THEN 5 ELSE 6 END, k.created_at`, clinicId);

/* ---------- inbound WhatsApp replies ---------- */
export async function handleInbound(rawPhone, rawText) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { handled: false, reason: 'bad_phone' };
  const text = String(rawText || '').trim();
  const patients = db.all('SELECT * FROM patients WHERE phone = ? AND deleted_at IS NULL', phone);
  if (!patients.length) return { handled: false, reason: 'unknown_sender' };
  const ids = patients.map((p) => p.id);
  const marks = ids.map(() => '?').join(',');
  const last = db.get(`SELECT * FROM messages WHERE direction = 'out' AND status = 'sent' AND ref_type IN ('sitting','appointment','recall','postop') AND patient_id IN (${marks}) ORDER BY created_at DESC, rowid DESC LIMIT 1`, ...ids);
  const patient = last ? patients.find((p) => p.id === last.patient_id) : patients[0];
  const clinic = getClinic(patient.clinic_id);
  logInbound({ clinicId: clinic.id, patientId: patient.id, body: text.slice(0, 500) });

  if (/^stop$/i.test(text)) { setOptIn(clinic, patient, false, 'whatsapp_reply', { actorType: 'patient', actorId: phone }); return { handled: true, action: 'opt_out' }; }
  const choice = /^\s*([12])\s*[.!)]?\s*$/.exec(text)?.[1];
  // Anything that is not an answer to our question goes to the receptionist (Retain).
  if (!last || !choice) return answerEnquiry(clinic, patient, text);
  const vars = { link: bookingLink(clinic) };
  const send = (template, extra = {}) => sendTemplate({ clinic, patient, template, vars: { ...vars, ...extra } });

  if (last.ref_type === 'sitting') {
    const s = db.get('SELECT * FROM sittings WHERE id = ? AND clinic_id = ?', last.ref_id, clinic.id);
    if (!s || s.status === 'done') return { handled: false, reason: 'stale' };
    if (choice === '1') {
      db.run("UPDATE sittings SET status = 'confirmed', reply = '1' WHERE id = ?", s.id);
      db.run("UPDATE tasks SET resolved_at = ?, outcome = 'confirmed' WHERE clinic_id = ? AND ref_type = 'sitting' AND ref_id = ? AND resolved_at IS NULL", nowIso(), clinic.id, s.id);
      await send('sitting_confirmed', { when: whenText(s.scheduled_at) });
      return { handled: true, action: 'confirmed' };
    }
    db.run("UPDATE sittings SET status = 'reschedule_requested', reply = '2', flagged_at = COALESCE(flagged_at, ?) WHERE id = ?", nowIso(), s.id);
    db.run("UPDATE appointments SET status = 'cancelled' WHERE sitting_id = ? AND clinic_id = ? AND status = 'booked'", s.id, clinic.id);
    openTask(clinic.id, patient.id, 'reschedule', 'sitting', s.id, 'Asked to reschedule. Offer new times.');
    await send('reschedule_ack');
    return { handled: true, action: 'reschedule_requested' };
  }
  if (last.ref_type === 'appointment') {
    const a = db.get('SELECT * FROM appointments WHERE id = ? AND clinic_id = ?', last.ref_id, clinic.id);
    if (!a || a.status !== 'booked') return { handled: false, reason: 'stale' };
    if (choice === '1') { await send('sitting_confirmed', { when: whenText(a.starts_at) }); return { handled: true, action: 'confirmed' }; }
    db.run("UPDATE appointments SET status = 'cancelled' WHERE id = ?", a.id);
    openTask(clinic.id, patient.id, 'reschedule', 'appointment', a.id, 'Asked to reschedule. Offer new times.');
    await send('reschedule_ack');
    return { handled: true, action: 'reschedule_requested' };
  }
  if (last.ref_type === 'recall') {
    if (choice === '1') { await send('recall_link'); return { handled: true, action: 'link_sent' }; }
    db.run("UPDATE recalls SET status = 'pending', due_on = ?, nudged_at = NULL WHERE id = ? AND clinic_id = ?", addDaysDate(localDate(), 14), last.ref_id, clinic.id);
    await send('recall_snooze');
    return { handled: true, action: 'snoozed' };
  }
  if (last.ref_type === 'postop') {
    const po = db.get('SELECT * FROM postops WHERE id = ? AND clinic_id = ?', last.ref_id, clinic.id);
    if (!po) return { handled: false, reason: 'stale' };
    db.run('UPDATE postops SET reply = ?, flagged = ? WHERE id = ?', choice, choice === '2' ? 1 : 0, po.id);
    if (choice === '2') {
      openTask(clinic.id, patient.id, 'postop_flag', 'postop', po.id, `Reported pain or swelling after ${po.procedure}. Call today.`);
      audit({ clinicId: clinic.id, actorType: 'patient', actorId: phone, action: 'postop.flag', entity: 'postop', entityId: po.id });
      await send('postop_flagged');
      return { handled: true, action: 'flagged' };
    }
    await send('postop_ok');
    return { handled: true, action: 'ok' };
  }
  return { handled: false, reason: 'no_context' };
}

/* ---------- reports ---------- */
export function report(clinicId, sinceIso) {
  const n = (sql, ...p) => db.get(sql, clinicId, sinceIso, ...p)?.n ?? 0;
  const appts = n("SELECT COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND status != 'cancelled'");
  const done = n("SELECT COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND status = 'done'");
  const noShow = n("SELECT COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND status = 'no_show'");
  const sittingsRecovered = n("SELECT COUNT(*) AS n FROM recoveries WHERE clinic_id = ? AND created_at >= ? AND kind = 'sitting'");
  const recallsConverted = n("SELECT COUNT(*) AS n FROM recoveries WHERE clinic_id = ? AND created_at >= ? AND kind = 'recall'");
  const revenue = n('SELECT COALESCE(SUM(amount),0) AS n FROM recoveries WHERE clinic_id = ? AND created_at >= ?');
  const recallsSent = n("SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND created_at >= ? AND template = 'recall_nudge' AND status = 'sent'");
  const remindersSent = n("SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND created_at >= ? AND template IN ('sitting_reminder','appt_reminder') AND status = 'sent'");
  const started = n("SELECT COUNT(*) AS n FROM treatments WHERE clinic_id = ? AND created_at >= ?");
  const completed = n("SELECT COUNT(*) AS n FROM treatments WHERE clinic_id = ? AND completed_at >= ?");
  const abandoned = n("SELECT COUNT(*) AS n FROM treatments WHERE clinic_id = ? AND created_at >= ? AND status = 'abandoned'");
  const monthly = db.all(
    `SELECT substr(created_at,1,7) AS month, SUM(amount) AS amount, COUNT(*) AS count FROM recoveries
     WHERE clinic_id = ? GROUP BY month ORDER BY month DESC LIMIT 6`, clinicId).reverse();
  const postopsSent = n('SELECT COUNT(*) AS n FROM postops WHERE clinic_id = ? AND sent_at >= ?');
  const postopsFlagged = n('SELECT COUNT(*) AS n FROM postops WHERE clinic_id = ? AND sent_at >= ? AND flagged = 1');
  const byDentist = db.all(
    `SELECT COALESCE(u.name, 'Not assigned') AS name, SUM(a.status = 'no_show') AS noShow, SUM(a.status IN ('done','no_show')) AS visits
     FROM appointments a LEFT JOIN users u ON u.id = a.dentist_id WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.status IN ('done','no_show')
     GROUP BY a.dentist_id ORDER BY noShow DESC`, clinicId, sinceIso);
  const repeat = db.all(
    `SELECT p.id, p.name, p.phone, COUNT(*) AS count, MAX(e.created_at) AS last FROM patient_events e JOIN patients p ON p.id = e.patient_id
     WHERE e.clinic_id = ? AND e.kind = 'no_show' AND p.deleted_at IS NULL GROUP BY p.id HAVING COUNT(*) >= 2 ORDER BY count DESC, last DESC LIMIT 50`, clinicId);
  return { postopsSent, postopsFlagged, byDentist, repeat, appts, done, noShow, noShowRate: appts ? noShow / (done + noShow || 1) : 0, sittingsRecovered, recallsConverted, revenue, recallsSent, remindersSent, started, completed, abandoned, monthly };
}

/** Data-health signal for the owner: share of today's finished visits that have stage data. */
export function dataHealth(clinicId) {
  const since = addDays(nowIso(), -7);
  const visits = db.get("SELECT COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND status = 'done'", clinicId, since).n;
  const stale = db.get("SELECT COUNT(*) AS n FROM treatments t WHERE t.clinic_id = ? AND t.status = 'active' AND NOT EXISTS (SELECT 1 FROM sittings s WHERE s.treatment_id = t.id AND s.status IN ('scheduled','confirmed','no_reply','reschedule_requested') )", clinicId).n;
  const active = db.get("SELECT COUNT(*) AS n FROM treatments WHERE clinic_id = ? AND status = 'active'", clinicId).n;
  return { visits, activeTreatments: active, unscheduled: stale, ok: stale === 0 };
}
/** Green under 10%, amber up to 20%, red above. */
export const noShowBand = (rate) => (rate < 0.1 ? 'ok' : rate <= 0.2 ? 'warn' : 'alert');

/* ---------- DPDP: access and erasure ---------- */
export function exportPatient(clinic, patientId) {
  const patient = db.get('SELECT * FROM patients WHERE id = ? AND clinic_id = ?', patientId, clinic.id);
  need(patient, 'Patient not found.', 404);
  const q = (sql) => db.all(sql, patientId, clinic.id);
  return {
    exportedAt: nowIso(), clinic: clinic.name, patient,
    treatments: q('SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ?'),
    sittings: q('SELECT * FROM sittings WHERE patient_id = ? AND clinic_id = ?'),
    appointments: q('SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ?'),
    recalls: q('SELECT * FROM recalls WHERE patient_id = ? AND clinic_id = ?'),
    documents: q('SELECT id, kind, title, body, mime, size, created_at FROM documents WHERE patient_id = ? AND clinic_id = ?'),
    timeline: q('SELECT kind, note, created_at FROM patient_events WHERE patient_id = ? AND clinic_id = ?'),
    toothChart: q('SELECT tooth_code, dentition_type, condition, severity, notes, patient_note, recorded_at FROM tooth_conditions WHERE patient_id = ? AND clinic_id = ?'),
    extraTeeth: q('SELECT tooth_code, dentition_type, anchor_tooth, position_label, created_at FROM tooth_extra WHERE patient_id = ? AND clinic_id = ?'),
    toothTreatments: q('SELECT tooth_code, treatment_name, fee, status, created_at FROM tooth_treatments WHERE patient_id = ? AND clinic_id = ?'),
    prescriptions: q('SELECT prescription_number, diagnosis, advice, status, created_at FROM prescriptions WHERE patient_id = ? AND clinic_id = ?'),
    labOrders: q('SELECT order_code, test_type, tooth_code, status, result_summary, created_at, completed_at FROM lab_orders WHERE patient_id = ? AND clinic_id = ?'),
    consentForms: q('SELECT title, status, sign_method, signer_name, signed_at, created_at FROM consent_forms WHERE patient_id = ? AND clinic_id = ?'),
    bills: q('SELECT number, status, total, paid, created_at FROM invoices WHERE patient_id = ? AND clinic_id = ?'),
    messages: q('SELECT direction, template, body, created_at FROM messages WHERE patient_id = ? AND clinic_id = ?'),
    consents: q('SELECT purpose, granted, source, created_at FROM consents WHERE patient_id = ? AND clinic_id = ?')
  };
}

/**
 * Erase a patient's personal data on request. Bills are financial records the clinic must keep, so
 * they stay attached to the anonymised row. Anonymous aggregates (recovered revenue) remain.
 */
export function erasePatient(clinic, patientId, by = {}, reason = null) {
  const p = db.get('SELECT * FROM patients WHERE id = ? AND clinic_id = ?', patientId, clinic.id);
  need(p && !p.deleted_at, 'Patient not found.', 404);
  const files = [
    ...db.all('SELECT path FROM documents WHERE patient_id = ? AND clinic_id = ? AND path IS NOT NULL', patientId, clinic.id).map((d) => d.path),
    ...db.all('SELECT signature_data_path AS path FROM consent_forms WHERE patient_id = ? AND clinic_id = ? AND signature_data_path IS NOT NULL', patientId, clinic.id).map((d) => d.path)
  ];
  db.tx(() => {
    for (const table of ['documents', 'prescriptions', 'consent_forms', 'lab_orders', 'tooth_treatments', 'tooth_extra', 'tooth_conditions', 'patient_events'])
      db.run(`DELETE FROM ${table} WHERE patient_id = ? AND clinic_id = ?`, patientId, clinic.id);
    db.run("UPDATE messages SET body = '[erased]' WHERE patient_id = ? AND clinic_id = ?", patientId, clinic.id);
    db.run("UPDATE tasks SET resolved_at = COALESCE(resolved_at, ?), outcome = 'erased', note = NULL WHERE patient_id = ? AND clinic_id = ?", nowIso(), patientId, clinic.id);
    db.run("UPDATE appointments SET status = CASE status WHEN 'booked' THEN 'cancelled' ELSE status END, reason = NULL, no_show_reason = NULL WHERE patient_id = ? AND clinic_id = ?", patientId, clinic.id);
    db.run('UPDATE invoices SET note = NULL WHERE patient_id = ? AND clinic_id = ?', patientId, clinic.id);
    db.run("UPDATE patients SET name = 'Erased patient', phone = ?, dob = NULL, notes = NULL, opt_in = 0, household_id = NULL, deleted_at = ? WHERE id = ?",
      `erased:${patientId}`, nowIso(), patientId);
    audit({ clinicId: clinic.id, ...by.actor, action: 'patient.erase', entity: 'patient', entityId: patientId, meta: reason ? { reason } : null });
  });
  files.forEach(removeFile);
}
