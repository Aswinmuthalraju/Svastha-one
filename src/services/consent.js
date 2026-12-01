/**
 * Treatment consent: a dentist creates it, the patient signs on screen (chairside or on their own
 * phone) or on paper that staff scan. Once signed it cannot be changed or voided by clinic staff.
 * Template wording is a draft and MUST be reviewed by the clinic's dentist and a lawyer.
 */
import * as db from '../db.js';
import * as D from '../domain.js';
import { id, token } from '../lib/ids.js';
import { nowIso, addHours, showDateTime, showDateYear, localDate } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { renderPdf } from '../lib/pdf.js';
import { saveFile, readFile, sniff, fromDataUrl, removeFile } from '../lib/files.js';
import { hmac } from '../lib/auth.js';
import { CONSENT_TEMPLATES, CONSENT_WORDS } from './consent-templates.js';
import { tamilAvailable } from '../lib/i18n.js';

export { CONSENT_TEMPLATES, CONSENT_WORDS };
export const CONSENT_STATUS = { pending: ['Awaiting signature', 'warn'], signed_digital: ['Signed on screen', 'ok'], signed_paper_uploaded: ['Signed on paper', 'ok'], voided: ['Voided', ''] };
const LINK_HOURS = 48;
const need = (c, m, s) => { if (!c) throw new D.UserError(m, s); };

export const getForm = (clinicId, formId) => db.get(
  `SELECT f.*, p.name AS pname, p.phone, p.dob, p.opt_in, u.name AS dname, m.qualification, m.council_reg FROM consent_forms f
   JOIN patients p ON p.id = f.patient_id JOIN users u ON u.id = f.dentist_id
   LEFT JOIN memberships m ON m.user_id = f.dentist_id AND m.clinic_id = f.clinic_id
   WHERE f.id = ? AND f.clinic_id = ? AND p.deleted_at IS NULL`, formId, clinicId);
export const listForms = (clinicId, patientId) => db.all('SELECT * FROM consent_forms WHERE clinic_id = ? AND patient_id = ? ORDER BY created_at DESC', clinicId, patientId);
export const isMinor = (dob) => !!dob && dob > `${Number(localDate().slice(0, 4)) - 18}${localDate().slice(4)}`;

export function createForm(clinic, patient, dentistId, input, by = {}) {
  need(D.isClinicDentist(clinic.id, dentistId), 'Only a dentist can create a consent form.', 403);
  const tpl = CONSENT_TEMPLATES[input.template];
  need(tpl, 'Choose a procedure.');
  // Tamil consent wording follows the same review switch as the Tamil screens.
  const lang = input.lang === 'ta' && tamilAvailable() ? 'ta' : 'en';
  const text = (k, max = 3000) => String(input[k] ?? '').trim().slice(0, max);
  const title = text('title', 120) || tpl[lang].title;
  const risks = text('risks') || tpl[lang].risks, benefits = text('benefits') || tpl[lang].benefits, alternatives = text('alternatives') || tpl[lang].alternatives;
  need(title && risks && benefits && alternatives, 'Describe the procedure, its risks, benefits and alternatives.');
  const treatment = input.treatmentId ? db.get('SELECT id FROM treatments WHERE id = ? AND clinic_id = ? AND patient_id = ?', input.treatmentId, clinic.id, patient.id) : null;
  const fid = id('cf_');
  db.run(`INSERT INTO consent_forms (id, clinic_id, patient_id, treatment_id, dentist_id, template_key, title, risks_text, benefits_text, alternatives_text, lang, created_by, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, fid, clinic.id, patient.id, treatment?.id ?? null, dentistId, input.template, title, risks, benefits, alternatives, lang, by.actor?.actorId ?? null, nowIso());
  audit({ clinicId: clinic.id, ...by.actor, action: 'consent_form.create', entity: 'consent', entityId: fid });
  return getForm(clinic.id, fid);
}

/** A one-time link for the patient's own phone. Only its hash is stored; a new link replaces the old. */
export function issueLink(clinic, formId, by = {}) {
  const t = token(24);
  const r = db.run("UPDATE consent_forms SET token_hash = ?, token_expires_at = ? WHERE id = ? AND clinic_id = ? AND status = 'pending'", hmac(`consent.${t}`), addHours(nowIso(), LINK_HOURS), formId, clinic.id);
  need(r.changes === 1, 'Only a form awaiting signature can be shared.');
  audit({ clinicId: clinic.id, ...by.actor, action: 'consent_form.link', entity: 'consent', entityId: formId });
  return t;
}
export function formByToken(t) {
  const f = db.get('SELECT id, clinic_id, token_expires_at FROM consent_forms WHERE token_hash = ?', hmac(`consent.${t}`));
  if (!f || f.token_expires_at < nowIso()) return null;
  return getForm(f.clinic_id, f.id);
}

function pdfBlocks(f) {
  const w = CONSENT_WORDS[f.lang];
  return [
    { kv: [[w.patient, f.pname], [w.patientId, f.patient_id], [w.dentist, [f.dname, f.qualification, f.council_reg && `${w.reg} ${f.council_reg}`].filter(Boolean).join(', ')], [w.procedure, f.title], [w.date, showDateYear(f.created_at)]] },
    { h: w.risks }, { p: f.risks_text }, { h: w.benefits }, { p: f.benefits_text }, { h: w.alternatives }, { p: f.alternatives_text },
    { h: w.declarationHead }, { p: w.declaration }
  ];
}
/** The unsigned document for printing. */
export const printable = (clinic, f) => renderPdf({
  clinic, title: `${CONSENT_WORDS[f.lang].heading}: ${f.title}`, footer: f.id,
  blocks: [...pdfBlocks(f), { lines: [CONSENT_WORDS[f.lang].signPatient, CONSENT_WORDS[f.lang].signName, CONSENT_WORDS[f.lang].signDentist, CONSENT_WORDS[f.lang].date] }]
});

export async function signDigitally(clinic, formId, { signature, signerName, signerRelation, understood }, method, by = {}) {
  const f = getForm(clinic.id, formId);
  need(f, 'Consent form not found.', 404);
  need(f.status === 'pending', 'This form can no longer be signed.', 409);
  need(understood, 'Tick the box to confirm the risks, benefits and alternatives were understood.');
  const name = String(signerName || '').trim().slice(0, 80);
  need(name.length >= 2, 'Enter the name of the person signing.');
  const relation = String(signerRelation || '').trim().slice(0, 40);
  need(!isMinor(f.dob) || relation, 'The patient is under 18. A parent or guardian must sign and state their relationship.');
  const img = fromDataUrl(signature, { types: ['image/png'], maxBytes: 400_000 });
  need(img && img.buf.length > 600, 'Draw the signature in the box.');
  const signedAt = nowIso();
  const w = CONSENT_WORDS[f.lang];
  const pdf = await renderPdf({
    clinic, title: `${w.heading}: ${f.title}`, footer: f.id,
    blocks: [...pdfBlocks(f), { signature: { image: img.buf, caption: `${name}${relation ? ` (${relation})` : ''} · ${showDateTime(signedAt)} · ${method === 'digital_phone' ? w.viaPhone : w.viaTablet}` } }]
  });
  const sigPath = saveFile(clinic.id, img.buf);
  const did = id('doc_'); const pdfPath = saveFile(clinic.id, pdf, did);
  try {
    db.tx(() => {
      const r = db.run(`UPDATE consent_forms SET status = 'signed_digital', sign_method = ?, signer_name = ?, signer_relation = ?, signature_data_path = ?, pdf_doc_id = ?, signed_at = ?, token_hash = NULL, token_expires_at = NULL
                        WHERE id = ? AND status = 'pending'`, method, name, relation || null, sigPath, did, signedAt, f.id);
      need(r.changes === 1, 'This form was already signed.', 409);
      db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_at) VALUES (?,?,?,?,?,?,?,?,1,?)', did, clinic.id, f.patient_id, 'consent', `Signed consent: ${f.title}`, 'application/pdf', pdfPath, pdf.length, signedAt);
      audit({ clinicId: clinic.id, ...by.actor, action: 'consent_form.signed', entity: 'consent', entityId: f.id, meta: { method } });
    });
  } catch (e) { removeFile(sigPath); removeFile(pdfPath); throw e; }
}

export function uploadScan(clinic, formId, buf, userId, by = {}) {
  const f = getForm(clinic.id, formId);
  need(f, 'Consent form not found.', 404);
  need(f.status === 'pending', 'This form is already closed.', 409);
  const mime = sniff(buf);
  need(mime, 'Upload a PDF or a photo (JPG, PNG, WebP).');
  const did = id('doc_'); const rel = saveFile(clinic.id, buf, did); const at = nowIso();
  db.tx(() => {
    db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,1,?,?)', did, clinic.id, f.patient_id, 'consent', `Signed consent (scan): ${f.title}`, mime, rel, buf.length, userId, at);
    db.run("UPDATE consent_forms SET status = 'signed_paper_uploaded', sign_method = 'paper', pdf_doc_id = ?, signed_at = ?, uploaded_by = ?, token_hash = NULL, token_expires_at = NULL WHERE id = ?", did, at, userId, f.id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'consent_form.scan_uploaded', entity: 'consent', entityId: f.id });
  });
}

export function voidForm(clinic, formId, by = {}) {
  const r = db.run("UPDATE consent_forms SET status = 'voided', token_hash = NULL, token_expires_at = NULL WHERE id = ? AND clinic_id = ? AND status = 'pending'", formId, clinic.id);
  need(r.changes === 1, 'Only an unsigned form can be voided.', 409);
  audit({ clinicId: clinic.id, ...by.actor, action: 'consent_form.void', entity: 'consent', entityId: formId });
}
export const readSignature = (f) => (f.signature_data_path ? readFile(f.signature_data_path) : null);
