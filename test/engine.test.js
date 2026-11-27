import test from 'node:test';
import assert from 'node:assert/strict';
import { db, D, makeClinic, makePatient, futureWeekday } from './helpers.js';
import { tick } from '../src/scheduler.js';
import { localToIso, addHours, addDays } from '../src/lib/dates.js';
import { sentLog } from '../src/lib/whatsapp/console.js';

const inbox = () => db.all('SELECT template, status FROM messages WHERE direction = ? ORDER BY created_at', 'out');

test('sitting reminder, confirm by reply 1, then recovery tracking', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic);
  const tid = D.createTreatment(clinic, p, { name: 'Root canal', totalSittings: 3, feePerSitting: 3500 });
  const [s1] = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
  const date = futureWeekday(3);
  D.scheduleSitting(clinic, s1.id, localToIso(date, '11:00'));
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', s1.id).status, 'scheduled');

  // Too early: the reminder goes out 2 days before, not 3+ days before.
  const noon = (d) => localToIso(d, '12:00');
  let stats = await tick(noon(date).replace(/^(\d{4}-\d{2}-\d{2})/, () => addDays(localToIso(date, '12:00'), -4).slice(0, 10)));
  assert.equal(stats.reminders, 0);

  const dayBefore = addDays(localToIso(date, '12:00'), -1);
  stats = await tick(dayBefore);
  assert.equal(stats.reminders, 1);
  assert.ok(sentLog.at(-1).body.includes('Reply 1 to confirm'));
  assert.equal((await tick(dayBefore)).reminders, 0, 'idempotent');

  const r = await D.handleInbound('+91 98400 12345', '1');
  assert.equal(r.action, 'confirmed');
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', s1.id).status, 'confirmed');
  assert.equal(db.get('SELECT COUNT(*) AS n FROM recoveries').n, 0, 'a confirmed sitting is not recovered revenue');
});

test('no reply flows to Call today, and a completed sitting counts as recovered revenue', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Ravi Iyer', phone: '9840099999' });
  const tid = D.createTreatment(clinic, p, { name: 'Implant', totalSittings: 2, feePerSitting: 12000 });
  const [s1] = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
  const date = futureWeekday(6);
  const start = localToIso(date, '10:00');
  D.scheduleSitting(clinic, s1.id, start);

  await tick(addDays(start, -2).replace(/T.*/, 'T06:00:00.000Z')); // 11:30 IST, reminder due
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', s1.id).status, 'scheduled');
  const later = addHours(db.get('SELECT reminder_sent_at AS r FROM sittings WHERE id = ?', s1.id).r, 25);
  const stats = await tick(later);
  assert.equal(stats.noReply, 1);
  const calls = D.openTasks(clinic.id);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].kind, 'no_reply');

  // The patient shows up after the call.
  const appt = db.get('SELECT * FROM appointments WHERE sitting_id = ?', s1.id);
  D.advanceAppointment(clinic, appt.id, 'arrived');
  D.advanceAppointment(clinic, appt.id, 'in_consult');
  const out = D.advanceAppointment(clinic, appt.id, 'done');
  assert.equal(out.nextSitting.seq, 2);
  const rec = db.all('SELECT * FROM recoveries');
  assert.equal(rec.length, 1);
  assert.equal(rec[0].amount, 12000);
  assert.equal(D.openTasks(clinic.id).length, 0, 'task closed when the patient attended');
  assert.equal(D.report(clinic.id, '2000-01-01').revenue, 12000);
});

test('reply 2 reschedules, frees the slot and opens a task', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Anita Rao', phone: '9840011111' });
  const tid = D.createTreatment(clinic, p, { name: 'Aligners', totalSittings: 2, feePerSitting: 5000 });
  const [s1] = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
  const date = futureWeekday(4);
  D.scheduleSitting(clinic, s1.id, localToIso(date, '15:00'));
  await tick(addDays(localToIso(date, '12:00'), -1));
  const r = await D.handleInbound('9840011111', '2');
  assert.equal(r.action, 'reschedule_requested');
  assert.equal(db.get("SELECT status FROM appointments WHERE sitting_id = ?", s1.id).status, 'cancelled');
  assert.equal(D.openTasks(clinic.id)[0].kind, 'reschedule');
  // Rebooking resolves the task.
  const next = futureWeekday(8);
  D.scheduleSitting(clinic, s1.id, localToIso(next, '15:00'));
  assert.equal(D.openTasks(clinic.id).length, 0);
});

test('patients without WhatsApp opt-in get no message, only a task', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Joseph D', phone: '9840022222', optIn: false });
  const tid = D.createTreatment(clinic, p, { name: 'Crown', totalSittings: 2, feePerSitting: 4000 });
  const [s1] = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
  const date = futureWeekday(3);
  D.scheduleSitting(clinic, s1.id, localToIso(date, '11:00'));
  const before = sentLog.length;
  const stats = await tick(addDays(localToIso(date, '12:00'), -1));
  assert.equal(stats.reminders, 0);
  assert.equal(sentLog.length, before);
  assert.equal(D.openTasks(clinic.id).length, 1);
});

test('post-op check-in: reply 2 flags the patient the same day', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Sunita Nair', phone: '9840033333' });
  const performed = '2030-03-05T05:00:00.000Z'; // 10:30 IST
  D.createPostop(clinic, p, 'extraction', performed);
  assert.equal((await tick('2030-03-05T10:00:00.000Z')).postops, 0, 'not due yet');
  const stats = await tick('2030-03-06T05:30:00.000Z'); // 11:00 IST next day
  assert.equal(stats.postops, 1);
  const r = await D.handleInbound('9840033333', '2');
  assert.equal(r.action, 'flagged');
  const t = D.openTasks(clinic.id)[0];
  assert.equal(t.kind, 'postop_flag');
  assert.match(sentLog.at(-1).body, /alerted/);
});

test('no WhatsApp reminders are sent overnight', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Night Owl', phone: '9840044444' });
  const tid = D.createTreatment(clinic, p, { name: 'Filling', totalSittings: 1, feePerSitting: 1000 });
  const [s] = db.all('SELECT * FROM sittings WHERE treatment_id = ?', tid);
  const date = futureWeekday(3);
  D.scheduleSitting(clinic, s.id, localToIso(date, '10:00'));
  const lateNight = localToIso(addDays(localToIso(date, '00:00'), -1).slice(0, 10), '23:00');
  assert.equal((await tick(lateNight)).reminders, 0);
});

test('STOP withdraws consent and is recorded', async () => {
  const { clinic } = makeClinic();
  makePatient(clinic, { name: 'Stop Me', phone: '9840055555' });
  await D.handleInbound('9840055555', 'STOP');
  assert.equal(db.get("SELECT opt_in FROM patients WHERE phone = '+919840055555'").opt_in, 0);
  assert.equal(db.get("SELECT granted FROM consents WHERE purpose = 'whatsapp_messages' ORDER BY rowid DESC LIMIT 1").granted, 0);
});

test('recall: nudge, lapse, then conversion is counted once', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Recall Rani', phone: '9840066666' });
  const date = futureWeekday(2);
  const appt = D.bookAppointment(clinic, p, { startsAt: localToIso(date, '10:00'), reason: 'Check-up' });
  D.advanceAppointment(clinic, appt.id, 'arrived'); D.advanceAppointment(clinic, appt.id, 'in_consult'); D.advanceAppointment(clinic, appt.id, 'done');
  const recalls = db.all('SELECT * FROM recalls WHERE patient_id = ?', p.id);
  assert.equal(recalls.length, 2);
  const due = recalls.map((r) => r.due_on).sort()[0];
  const stats = await tick(localToIso(due, '12:00'));
  assert.equal(stats.recallNudges, 1);
  const lapse = addDays(localToIso(due, '12:00'), 22);
  assert.equal((await tick(lapse)).lapsed, 1);
  assert.equal(D.openTasks(clinic.id).filter((t) => t.kind === 'lapsed_recall').length, 1);
  // The patient finally books and attends.
  const d2 = localToIso(futureWeekday(10), '10:00');
  const a2 = D.bookAppointment(clinic, p, { startsAt: d2 });
  assert.equal(D.openTasks(clinic.id).length, 0);
  D.advanceAppointment(clinic, a2.id, 'arrived'); D.advanceAppointment(clinic, a2.id, 'in_consult'); D.advanceAppointment(clinic, a2.id, 'done');
  assert.equal(db.all("SELECT * FROM recoveries WHERE kind = 'recall' AND patient_id = ?", p.id).length, 1);
});

test('double booking the same slot is refused', () => {
  const { clinic } = makeClinic();
  const a = makePatient(clinic, { name: 'A One', phone: '9840077771' });
  const b = makePatient(clinic, { name: 'B Two', phone: '9840077772' });
  const t = localToIso(futureWeekday(3), '11:00');
  D.bookAppointment(clinic, a, { startsAt: t });
  assert.throws(() => D.bookAppointment(clinic, b, { startsAt: t }), /no longer available/);
});

test('invalid phone numbers are rejected', () => {
  const { clinic } = makeClinic();
  assert.throws(() => makePatient(clinic, { name: 'Bad Phone', phone: '12345' }), /valid 10-digit/);
});
