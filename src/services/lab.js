/**
 * In-house lab: dentist orders from inside the patient record (so the patient is bound, never typed),
 * lab processes and publishes a PDF, the patient receives it or reception prints it.
 */
import * as db from '../db.js';
import * as D from '../domain.js';
import { id } from '../lib/ids.js';
import { nowIso, localDate, showDateTime } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { renderPdf } from '../lib/pdf.js';
import { saveFile, sniff } from '../lib/files.js';
import { signFileLink } from '../lib/auth.js';
import { sendTemplate } from '../lib/whatsapp/index.js';
import { config } from '../config.js';
import { nextCounter } from './counters.js';
import { isTooth } from './teeth.js';

export const TEST_TYPES = ['IOPA X-ray', 'OPG', 'CBCT', 'Blood sugar / HbA1c', 'Crown shade and impression', 'Denture work', 'Biopsy', 'Other'];
export const LAB_STATUS = { requested: 'Requested', in_progress: 'In progress', completed: 'Completed', rejected: 'Re-collect needed' };
const need = (c, m, s) => { if (!c) throw new D.UserError(m, s); };

export const getOrder = (clinicId, orderId) => db.get(
  `SELECT o.*, p.name AS pname, p.phone, p.dob, p.opt_in, u.name AS dname, c.name AS cname FROM lab_orders o
   JOIN patients p ON p.id = o.patient_id JOIN users u ON u.id = o.dentist_id LEFT JOIN users c ON c.id = o.completed_by
   WHERE o.id = ? AND o.clinic_id = ? AND p.deleted_at IS NULL`, orderId, clinicId);
export const listOrders = (clinicId, statuses, limit = 100) => db.all(
  `SELECT o.*, p.name AS pname, p.phone, p.dob, p.opt_in, u.name AS dname FROM lab_orders o JOIN patients p ON p.id = o.patient_id JOIN users u ON u.id = o.dentist_id
   WHERE o.clinic_id = ? AND p.deleted_at IS NULL AND o.status IN (${statuses.map(() => '?').join(',')})
   ORDER BY CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END, CASE o.urgency WHEN 'urgent' THEN 0 ELSE 1 END,
     CASE WHEN o.status = 'completed' THEN o.completed_at END DESC, o.created_at LIMIT ?`, clinicId, ...statuses, limit);

export function createOrder(clinic, patient, dentistId, input, by = {}) {
  const testType = String(input.testType === 'Other' ? input.custom : input.testType || '').trim().slice(0, 80);
  need(testType, 'Choose the test or lab work.');
  const tooth = String(input.tooth || '').trim();
  need(!tooth || isTooth(tooth), 'Enter an FDI tooth number such as 36.');
  need(D.isClinicDentist(clinic.id, dentistId), 'Only a dentist can send lab orders.', 403);
  const oid = id('lo_');
  db.tx(() => {
    const year = localDate().slice(0, 4);
    const code = `LAB-${year}-${String(nextCounter(clinic.id, `lab:${year}`)).padStart(4, '0')}`;
    db.run('INSERT INTO lab_orders (id, clinic_id, order_code, patient_id, dentist_id, test_type, tooth_code, urgency, instructions, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      oid, clinic.id, code, patient.id, dentistId, testType, tooth || null, input.urgency === 'urgent' ? 'urgent' : 'routine', String(input.instructions || '').trim().slice(0, 1000) || null, nowIso());
    audit({ clinicId: clinic.id, ...by.actor, action: 'lab.order', entity: 'lab_order', entityId: oid });
  });
  return getOrder(clinic.id, oid);
}

export function startOrder(clinic, orderId, by = {}) {
  const r = db.run("UPDATE lab_orders SET status = 'in_progress', started_at = ?, reject_reason = NULL WHERE id = ? AND clinic_id = ? AND status IN ('requested','rejected')", nowIso(), orderId, clinic.id);
  need(r.changes === 1, 'This order cannot be started.');
  audit({ clinicId: clinic.id, ...by.actor, action: 'lab.start', entity: 'lab_order', entityId: orderId });
}

export function rejectOrder(clinic, orderId, reason, by = {}) {
  reason = String(reason || '').trim().slice(0, 200);
  need(reason.length >= 3, 'Say why the sample needs to be collected again.');
  const r = db.run("UPDATE lab_orders SET status = 'rejected', reject_reason = ? WHERE id = ? AND clinic_id = ? AND status IN ('requested','in_progress')", reason, orderId, clinic.id);
  need(r.changes === 1, 'This order can no longer be rejected.');
  audit({ clinicId: clinic.id, ...by.actor, action: 'lab.reject', entity: 'lab_order', entityId: orderId });
}

/** Attach a scan or machine report to an open order. */
export function attachFile(clinic, orderId, buf, title, userId, by = {}) {
  const o = getOrder(clinic.id, orderId);
  need(o, 'Order not found.', 404);
  need(['requested', 'in_progress'].includes(o.status), 'Files can only be added to an open order.');
  const mime = sniff(buf);
  need(mime, 'Only PDF, JPG, PNG or WebP files are accepted.');
  const did = id('doc_');
  const rel = saveFile(clinic.id, buf, did);
  // Not shared with the patient until the result is published.
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at, lab_order_id) VALUES (?,?,?,?,?,?,?,?,0,?,?,?)',
    did, clinic.id, o.patient_id, 'lab', `${o.order_code} ${title || 'attachment'}`.slice(0, 120), mime, rel, buf.length, userId, nowIso(), o.id);
  audit({ clinicId: clinic.id, ...by.actor, action: 'lab.attach', entity: 'lab_order', entityId: o.id });
  return did;
}

export async function completeOrder(clinic, orderId, summary, user, by = {}) {
  const o = getOrder(clinic.id, orderId);
  need(o, 'Order not found.', 404);
  need(o.status === 'in_progress', 'Start the order before publishing a result.');
  summary = String(summary || '').trim().slice(0, 6000);
  need(summary.length >= 3, 'Enter the findings.');
  const footer = (() => { try { return JSON.parse(db.get('SELECT prefs_json FROM users WHERE id = ?', user.id).prefs_json).labFooter || ''; } catch { return ''; } })();
  const doneAt = nowIso();
  const pdf = await renderPdf({
    clinic, title: `Lab report ${o.order_code}`, footer,
    blocks: [
      { kv: [['Order ID', o.order_code], ['Patient', o.pname], ['Patient ID', o.patient_id], ['Test or work', o.test_type], ['Tooth', o.tooth_code || 'Not specified'], ['Requested by', o.dname], ['Requested', showDateTime(o.created_at)], ['Completed', showDateTime(doneAt)]] },
      { h: 'Findings' }, { p: summary },
      { h: 'Completed by' }, { p: [user.name, footer].filter(Boolean).join(' · ') }
    ]
  });
  const did = id('doc_');
  const rel = saveFile(clinic.id, pdf, did);
  db.tx(() => {
    const r = db.run("UPDATE lab_orders SET status = 'completed', result_summary = ?, result_pdf_doc_id = ?, completed_by = ?, completed_at = ? WHERE id = ? AND status = 'in_progress'", summary, did, user.id, doneAt, o.id);
    need(r.changes === 1, 'This order was already completed.', 409);
    db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at, lab_order_id) VALUES (?,?,?,?,?,?,?,?,1,?,?,?)',
      did, clinic.id, o.patient_id, 'lab', `Lab report ${o.order_code}: ${o.test_type}`, 'application/pdf', rel, pdf.length, user.id, doneAt, o.id);
    db.run('UPDATE documents SET shared = 1 WHERE lab_order_id = ? AND clinic_id = ?', o.id, clinic.id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'lab.complete', entity: 'lab_order', entityId: o.id });
  });
  return deliver(clinic, o.id, did);
}

/** Send to the patient if they agreed to WhatsApp, otherwise flag it for printing. */
async function deliver(clinic, orderId, docId) {
  const o = getOrder(clinic.id, orderId);
  const patient = D.getPatient(clinic.id, o.patient_id);
  let delivery = 'print';
  if (patient.opt_in) {
    const r = await sendTemplate({ clinic, patient, template: 'lab_report_ready', dedupeKey: `lab:${o.id}`, ref: { type: 'lab_order', id: o.id },
      vars: { what: o.test_type, link: D.patientAppLink() }, mediaUrl: `${config.baseUrl}${signFileLink(docId, 60 * 24)}` });
    if (r.sent) delivery = 'sent';
  }
  db.run('UPDATE lab_orders SET delivery = ? WHERE id = ?', delivery, o.id);
  return { delivery };
}

export function markHandedOver(clinic, orderId, by = {}) {
  const r = db.run("UPDATE lab_orders SET delivery = 'handed_over' WHERE id = ? AND clinic_id = ? AND status = 'completed' AND delivery = 'print'", orderId, clinic.id);
  need(r.changes === 1, 'Nothing to hand over for this order.');
  audit({ clinicId: clinic.id, ...by.actor, action: 'lab.handover', entity: 'lab_order', entityId: orderId });
}
