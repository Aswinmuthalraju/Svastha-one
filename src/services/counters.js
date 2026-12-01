import * as db from '../db.js';
/** Gap-free per-clinic sequence. Call inside the transaction that uses the number. */
export function nextCounter(clinicId, key) {
  db.run('INSERT INTO counters (clinic_id, key, value) VALUES (?,?,1) ON CONFLICT(clinic_id, key) DO UPDATE SET value = value + 1', clinicId, key);
  return db.get('SELECT value FROM counters WHERE clinic_id = ? AND key = ?', clinicId, key).value;
}
