/**
 * The only way records leave the system. Admin only (enforced by the route guard), a written reason
 * is required, and every deletion is audited. Other roles correct, cancel, void or reject.
 */
import * as db from '../db.js';
import * as D from '../domain.js';
import { audit } from '../lib/audit.js';
import { removeFile } from '../lib/files.js';

const need = (c, m, s) => { if (!c) throw new D.UserError(m, s); };
const row = (table, clinicId, rid) => db.get(`SELECT * FROM ${table} WHERE id = ? AND clinic_id = ?`, rid, clinicId);

const TYPES = {
  document: { table: 'documents', run(c, d) {
    need(!db.get('SELECT 1 FROM consent_forms WHERE (pdf_doc_id = ?) AND clinic_id = ?', d.id, c), 'This file belongs to a consent form. Delete the consent form instead.');
    need(!db.get('SELECT 1 FROM lab_orders WHERE result_pdf_doc_id = ? AND clinic_id = ?', d.id, c), 'This file is a lab result. Delete the lab order instead.');
    db.run('DELETE FROM documents WHERE id = ?', d.id); return [d.path];
  } },
  appointment: { table: 'appointments', run(c, a) {
    if (a.sitting_id && ['booked', 'arrived', 'in_consult'].includes(a.status))
      db.run("UPDATE sittings SET status = 'unscheduled', scheduled_at = NULL WHERE id = ? AND status != 'done'", a.sitting_id);
    db.run('DELETE FROM appointments WHERE id = ?', a.id); return [];
  } },
  event: { table: 'patient_events', run(c, e) { db.run('DELETE FROM patient_events WHERE id = ?', e.id); return []; } },
  tooth: { table: 'tooth_conditions', run(c, t) { db.run('DELETE FROM tooth_conditions WHERE id = ?', t.id); return []; } },
  tooth_extra: { table: 'tooth_extra', run(c, t) { db.run('DELETE FROM tooth_extra WHERE id = ?', t.id); return []; } },
  tooth_treatment: { table: 'tooth_treatments', run(c, t) { db.run('DELETE FROM tooth_treatments WHERE id = ?', t.id); return []; } },
  prescription: { table: 'prescriptions', run(c, p) { db.run('DELETE FROM prescriptions WHERE id = ?', p.id); return []; } },
  treatment: { table: 'treatments', run(c, t) {
    const sittings = db.all('SELECT id FROM sittings WHERE treatment_id = ?', t.id);
    for (const s of sittings) {
      db.run("UPDATE appointments SET status = 'cancelled' WHERE sitting_id = ? AND clinic_id = ? AND status = 'booked'", s.id, c);
      db.run("DELETE FROM tasks WHERE clinic_id = ? AND ref_type = 'sitting' AND ref_id = ?", c, s.id);
    }
    db.run('DELETE FROM treatments WHERE id = ?', t.id); return [];
  } },
  lab_order: { table: 'lab_orders', run(c, o) {
    const files = db.all('SELECT path FROM documents WHERE lab_order_id = ? AND clinic_id = ?', o.id, c).map((d) => d.path);
    db.run('DELETE FROM documents WHERE lab_order_id = ? AND clinic_id = ?', o.id, c);
    db.run('DELETE FROM lab_orders WHERE id = ?', o.id); return files;
  } },
  consent: { table: 'consent_forms', run(c, f) {
    const files = [f.signature_data_path];
    if (f.pdf_doc_id) { const d = row('documents', c, f.pdf_doc_id); if (d) { files.push(d.path); db.run('DELETE FROM documents WHERE id = ?', d.id); } }
    db.run('DELETE FROM consent_forms WHERE id = ?', f.id); return files;
  } },
  invoice: { table: 'invoices', run(c, i) { db.run('DELETE FROM invoices WHERE id = ?', i.id); return []; } },
  expense: { table: 'expenses', run(c, e) { db.run('DELETE FROM expenses WHERE id = ?', e.id); return []; } }
};

export function checkReason(reason) {
  const r = String(reason || '').trim().slice(0, 300);
  need(r.length >= 5, 'Give a reason for the deletion (at least 5 characters).');
  return r;
}

export function deleteRecord(clinic, type, recordId, reason, by = {}) {
  need(Object.hasOwn(TYPES, type), 'Unknown record type.', 404);
  const why = checkReason(reason);
  const t = TYPES[type];
  let files = [], patientId = null;
  db.tx(() => {
    const r = row(t.table, clinic.id, recordId);
    need(r, 'Record not found.', 404);
    patientId = r.patient_id || null;
    files = t.run(clinic.id, r);
    audit({ clinicId: clinic.id, ...by.actor, action: 'record.delete', entity: type, entityId: recordId, meta: { reason: why, patientId } });
  });
  files.forEach(removeFile);
  return { patientId };
}

/**
 * Erase a whole patient. A deletion the patient asked for needs the owner's approval first;
 * cleaning up a duplicate or test entry needs only the admin's reason.
 */
export function erasePatientAsAdmin(clinic, patientId, { reason, confirmName }, by = {}) {
  const p = D.getPatient(clinic.id, patientId);
  need(p, 'Patient not found.', 404);
  need(String(confirmName || '').trim().toLowerCase() === p.name.toLowerCase(), 'Type the patient\'s name exactly to confirm.');
  const why = checkReason(reason);
  const request = db.get("SELECT * FROM tasks WHERE clinic_id = ? AND patient_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL", clinic.id, p.id);
  need(!request || request.approved_at, 'The patient asked for deletion. The clinic owner must approve the request before you erase.', 409);
  D.erasePatient(clinic, p.id, by, why);
}

export function approveErasure(clinic, taskId, userId, by = {}) {
  const r = db.run("UPDATE tasks SET approved_by = ?, approved_at = ? WHERE id = ? AND clinic_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL AND approved_at IS NULL",
    userId, new Date().toISOString(), taskId, clinic.id);
  need(r.changes === 1, 'That request is not waiting for approval.', 404);
  audit({ clinicId: clinic.id, ...by.actor, action: 'erasure.approve', entity: 'task', entityId: taskId });
}
