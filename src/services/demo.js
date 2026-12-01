/** Starter data for staff training during the trial. Fictional, and no patient has WhatsApp consent. */
import * as db from '../db.js';
import * as D from '../domain.js';
import { id } from '../lib/ids.js';
import { nowIso, localDate, localToIso, addHours } from '../lib/dates.js';

export function loadStarterData(clinic) {
  const today = localDate();
  const people = [['Sample Anitha', '9000990001', '09:30', 'Check-up'], ['Sample Bala', '9000990002', '10:00', 'Cleaning'], ['Sample Charu', '9000990003', '11:00', 'Tooth pain'], ['Sample Dinesh', '9000990004', '12:00', 'Review']];
  for (const [name, phone, time, reason] of people) {
    const p = D.createPatient(clinic, { name, phone, optIn: false, notes: 'Training data. Delete before go-live.' }, { source: 'demo' });
    const start = localToIso(today, time);
    db.run('INSERT INTO appointments (id, clinic_id, patient_id, starts_at, ends_at, reason, source, created_at) VALUES (?,?,?,?,?,?,?,?)', id('ap_'), clinic.id, p.id, start, addHours(start, 0.5), reason, 'demo', nowIso());
  }
}
