/**
 * The retention engine. tick() is idempotent: run it as often as you like (the worker runs it
 * every minute). Each outbound message has a dedupe key, so a message is never sent twice.
 */
import * as db from './db.js';
import { nowIso, addMs, addDays, localDate } from './lib/dates.js';
import { sendTemplate } from './lib/whatsapp/index.js';
import { openTask, whenText, getClinic, bookingLink } from './domain.js';
import { audit } from './lib/audit.js';

const HOUR = 3600e3;
const NO_REPLY_AFTER_H = 24;
const MISSED_AFTER_H = 2;
const LAPSE_AFTER_DAYS = 21;
const QUIET_FROM = 21, QUIET_TO = 8; // no WhatsApp reminders overnight (IST)

const istHour = (iso) => new Date(new Date(iso).getTime() + 330 * 60e3).getUTCHours();
const quiet = (iso) => { const h = istHour(iso); return h >= QUIET_FROM || h < QUIET_TO; };

export async function tick(now = nowIso()) {
  const stats = { reminders: 0, noReply: 0, missed: 0, apptReminders: 0, recallNudges: 0, lapsed: 0, postops: 0, skipped: 0 };
  const canSend = !quiet(now);

  /* 1. Sitting reminders, N days before the sitting */
  for (const s of db.all(
    `SELECT s.*, t.name AS tname, t.total_sittings, c.reminder_days_before AS days FROM sittings s
     JOIN treatments t ON t.id = s.treatment_id JOIN clinics c ON c.id = s.clinic_id
     WHERE s.status = 'scheduled' AND s.reminder_sent_at IS NULL AND s.scheduled_at > ?`, now)) {
    if (s.scheduled_at > addMs(now, s.days * 24 * HOUR)) continue;
    const clinic = getClinic(s.clinic_id);
    const patient = db.get('SELECT * FROM patients WHERE id = ? AND deleted_at IS NULL', s.patient_id);
    if (!patient) continue;
    if (!patient.opt_in) {
      // No consent to message: staff must call instead.
      db.run('UPDATE sittings SET reminder_sent_at = ?, flagged_at = COALESCE(flagged_at, ?) WHERE id = ?', now, now, s.id);
      openTask(clinic.id, patient.id, 'no_reply', 'sitting', s.id, `No WhatsApp consent. Call to remind about sitting ${s.seq} of ${s.total_sittings}.`);
      stats.skipped++;
      continue;
    }
    if (!canSend) continue;
    const r = await sendTemplate({ clinic, patient, template: 'sitting_reminder', dedupeKey: `sit_rem:${s.id}:${s.scheduled_at}`, ref: { type: 'sitting', id: s.id },
      vars: { what: s.tname, n: s.seq, total: s.total_sittings, when: whenText(s.scheduled_at) } });
    if (r.sent || r.reason === 'duplicate') { db.run('UPDATE sittings SET reminder_sent_at = ? WHERE id = ?', now, s.id); if (r.sent) stats.reminders++; }
  }

  /* 2. No reply a day after the reminder: onto the Call today list */
  for (const s of db.all(
    `SELECT s.*, t.total_sittings FROM sittings s JOIN treatments t ON t.id = s.treatment_id
     WHERE s.status = 'scheduled' AND s.reminder_sent_at IS NOT NULL AND s.reminder_sent_at <= ? AND s.scheduled_at > ?`,
    addMs(now, -NO_REPLY_AFTER_H * HOUR), now)) {
    db.tx(() => {
      db.run("UPDATE sittings SET status = 'no_reply', flagged_at = COALESCE(flagged_at, ?) WHERE id = ?", now, s.id);
      openTask(s.clinic_id, s.patient_id, 'no_reply', 'sitting', s.id, `No reply to the reminder for sitting ${s.seq} of ${s.total_sittings}.`);
    });
    stats.noReply++;
  }

  /* 3. Sittings whose time has passed without a visit */
  for (const s of db.all(
    `SELECT s.* FROM sittings s WHERE s.status IN ('scheduled','confirmed','no_reply') AND s.scheduled_at < ?`, addMs(now, -MISSED_AFTER_H * HOUR))) {
    db.tx(() => {
      db.run("UPDATE sittings SET status = 'missed', flagged_at = COALESCE(flagged_at, ?) WHERE id = ?", now, s.id);
      db.run("UPDATE appointments SET status = 'no_show' WHERE sitting_id = ? AND status = 'booked'", s.id);
      openTask(s.clinic_id, s.patient_id, 'no_reply', 'sitting', s.id, 'Missed the sitting. Call to rebook.');
    });
    stats.missed++;
  }

  /* 4. Reminder for one-off appointments, 24 hours before */
  for (const a of db.all(
    `SELECT a.* FROM appointments a WHERE a.status = 'booked' AND a.sitting_id IS NULL AND a.reminder_sent_at IS NULL
     AND a.starts_at > ? AND a.starts_at <= ?`, now, addMs(now, 24 * HOUR))) {
    if (!canSend) break;
    const clinic = getClinic(a.clinic_id);
    const patient = db.get('SELECT * FROM patients WHERE id = ? AND deleted_at IS NULL', a.patient_id);
    if (!patient) continue;
    const r = await sendTemplate({ clinic, patient, template: 'appt_reminder', dedupeKey: `appt_rem:${a.id}`, ref: { type: 'appointment', id: a.id }, vars: { when: whenText(a.starts_at) } });
    db.run('UPDATE appointments SET reminder_sent_at = ? WHERE id = ?', now, a.id);
    if (r.sent) stats.apptReminders++;
  }

  /* 5. Recalls that fall due */
  const today = localDate(now);
  for (const r of db.all(
    `SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id
     WHERE r.status = 'pending' AND r.due_on <= ?`, today)) {
    const clinic = getClinic(r.clinic_id);
    const patient = db.get('SELECT * FROM patients WHERE id = ? AND deleted_at IS NULL', r.patient_id);
    if (!patient) continue;
    if (!patient.opt_in) {
      db.run("UPDATE recalls SET status = 'lapsed', lapsed_at = ? WHERE id = ?", now, r.id);
      openTask(clinic.id, patient.id, 'lapsed_recall', 'recall', r.id, `${r.label} is due. No WhatsApp consent, so call.`);
      stats.skipped++;
      continue;
    }
    if (!canSend) continue;
    const res = await sendTemplate({ clinic, patient, template: 'recall_nudge', dedupeKey: `recall:${r.id}:${r.due_on}`, ref: { type: 'recall', id: r.id }, vars: { what: r.label.toLowerCase(), link: bookingLink(clinic) } });
    if (res.sent || res.reason === 'duplicate') { db.run("UPDATE recalls SET status = 'nudged', nudged_at = ? WHERE id = ?", now, r.id); if (res.sent) stats.recallNudges++; }
  }
  /* 5b. Nudged but never booked: lapsed list for the clinic to call */
  for (const r of db.all(`SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.status = 'nudged' AND r.nudged_at <= ?`, addDays(now, -LAPSE_AFTER_DAYS))) {
    db.tx(() => {
      db.run("UPDATE recalls SET status = 'lapsed', lapsed_at = ? WHERE id = ?", now, r.id);
      openTask(r.clinic_id, r.patient_id, 'lapsed_recall', 'recall', r.id, `${r.label} overdue. No booking after the reminder.`);
    });
    stats.lapsed++;
  }

  /* 6. Post-op check-ins */
  for (const p of db.all('SELECT * FROM postops WHERE sent_at IS NULL AND due_at <= ?', now)) {
    if (!canSend) break;
    const clinic = getClinic(p.clinic_id);
    const patient = db.get('SELECT * FROM patients WHERE id = ? AND deleted_at IS NULL', p.patient_id);
    if (!patient) { db.run('UPDATE postops SET sent_at = ? WHERE id = ?', now, p.id); continue; }
    const r = await sendTemplate({ clinic, patient, template: 'postop_checkin', dedupeKey: `postop:${p.id}`, ref: { type: 'postop', id: p.id }, vars: { what: p.procedure } });
    db.run('UPDATE postops SET sent_at = ? WHERE id = ?', now, p.id);
    if (r.sent) stats.postops++;
  }

  if (Object.values(stats).some(Boolean)) audit({ action: 'scheduler.tick', meta: stats });
  return stats;
}
