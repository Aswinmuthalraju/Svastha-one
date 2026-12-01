/** Structured prescriptions: dentist-authored, locked once issued, deliverable to patient portal + PDF. */
import * as db from '../db.js';
import { id } from '../lib/ids.js';
import { nowIso, localDate, showDateYear, showDateTime } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { renderPdf } from '../lib/pdf.js';
import { UserError } from '../domain.js';
import { nextCounter } from './counters.js';

const need = (c, m, s) => { if (!c) throw new UserError(m, s); };

export function listPrescriptions(clinicId, patientId, { forPatient = false } = {}) {
  const rows = db.all(
    `SELECT r.*, u.name AS dentist_name, m.qualification, m.council_reg, m.signature_line
     FROM prescriptions r
     JOIN users u ON u.id = r.dentist_id
     LEFT JOIN memberships m ON m.user_id = r.dentist_id AND m.clinic_id = r.clinic_id
     WHERE r.clinic_id = ? AND r.patient_id = ? ${forPatient ? 'AND r.shared = 1' : ''}
     ORDER BY r.created_at DESC, r.rowid DESC`,
    clinicId, patientId
  );
  for (const r of rows) {
    r.items = db.all('SELECT * FROM prescription_items WHERE prescription_id = ? ORDER BY rowid', r.id);
  }
  return rows;
}

export function getPrescription(clinicId, rxId) {
  const r = db.get(
    `SELECT r.*, p.name AS pname, p.phone AS pphone, p.dob AS pdob,
            u.name AS dentist_name, m.qualification, m.council_reg, m.signature_line
     FROM prescriptions r
     JOIN patients p ON p.id = r.patient_id
     JOIN users u ON u.id = r.dentist_id
     LEFT JOIN memberships m ON m.user_id = r.dentist_id AND m.clinic_id = r.clinic_id
     WHERE r.id = ? AND r.clinic_id = ?`,
    rxId, clinicId
  );
  if (!r) return null;
  r.items = db.all('SELECT * FROM prescription_items WHERE prescription_id = ? ORDER BY rowid', r.id);
  r.amendments = db.all(
    `SELECT r.*, u.name AS dentist_name FROM prescriptions r JOIN users u ON u.id = r.dentist_id
     WHERE r.addendum_of = ? AND r.clinic_id = ? ORDER BY r.created_at`,
    r.id, clinicId
  );
  for (const a of r.amendments) {
    a.items = db.all('SELECT * FROM prescription_items WHERE prescription_id = ? ORDER BY rowid', a.id);
  }
  return r;
}

function cleanItems(rawItems) {
  const items = (rawItems || []).map((it) => ({
    medicine: String(it.medicine || '').trim().slice(0, 120),
    dose: String(it.dose || '').trim().slice(0, 60),
    frequency: String(it.frequency || '').trim().slice(0, 60),
    duration: String(it.duration || '').trim().slice(0, 60),
    instructions: String(it.instructions || '').trim().slice(0, 200) || null
  })).filter((it) => it.medicine);
  need(items.length > 0, 'Add at least one medicine.');
  for (const it of items) {
    need(it.dose && it.frequency && it.duration, `Enter dose, frequency and duration for ${it.medicine}.`);
  }
  return items;
}

export function createPrescription(clinic, patient, { diagnosis = '', advice = '', items, shared = true, addendumOf = null }, dentistId, by = {}) {
  const clean = cleanItems(items);
  const diag = String(diagnosis || '').trim().slice(0, 300) || null;
  const adv = String(advice || '').trim().slice(0, 1000) || null;
  const rxId = id('rx_');
  db.tx(() => {
    const year = localDate().slice(0, 4);
    const rxNumber = `RX-${year}-${String(nextCounter(clinic.id, `rx:${year}`)).padStart(4, '0')}`;
    db.run(
      'INSERT INTO prescriptions (id, clinic_id, patient_id, dentist_id, prescription_number, diagnosis, advice, status, addendum_of, shared, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      rxId, clinic.id, patient.id, dentistId, rxNumber, diag, adv, 'issued', addendumOf, shared ? 1 : 0, nowIso()
    );
    for (const it of clean) {
      db.run(
        'INSERT INTO prescription_items (id, clinic_id, prescription_id, medicine_name, dose, frequency, duration, instructions) VALUES (?,?,?,?,?,?,?,?)',
        id('ri_'), clinic.id, rxId, it.medicine, it.dose, it.frequency, it.duration, it.instructions
      );
    }
    if (addendumOf) {
      db.run("UPDATE prescriptions SET status = 'amended' WHERE id = ? AND clinic_id = ?", addendumOf, clinic.id);
    }
    audit({ clinicId: clinic.id, ...by.actor, action: addendumOf ? 'prescription.amend' : 'prescription.create', entity: 'prescription', entityId: rxId, meta: { rxNumber } });
  });
  return getPrescription(clinic.id, rxId);
}

export async function prescriptionPdf(clinic, rx) {
  const sign = rx.signature_line || [rx.dentist_name, rx.qualification, rx.council_reg && `Reg. No. ${rx.council_reg}`].filter(Boolean).join(', ');
  const kv = [
    ['Prescription No.', rx.prescription_number],
    ['Date', showDateYear(rx.created_at)],
    ['Patient', rx.pname],
    ['Prescribed by', [rx.dentist_name, rx.qualification].filter(Boolean).join(', ')],
    ...(rx.council_reg ? [['Dental Reg. No.', rx.council_reg]] : []),
    ...(rx.diagnosis ? [['Diagnosis', rx.diagnosis]] : [])
  ];
  const blocks = [
    { kv },
    { h: 'Medicines' },
    {
      table: {
        head: ['Medicine', 'Dose', 'Frequency', 'Duration', 'Instructions'],
        widths: [0.28, 0.14, 0.18, 0.15, 0.25],
        rows: rx.items.map((it) => [it.medicine_name, it.dose, it.frequency, it.duration, it.instructions || '–'])
      }
    },
    ...(rx.advice ? [{ h: 'Advice' }, { p: rx.advice }] : []),
    ...(rx.amendments || []).flatMap((a) => [
      { h: `Amendment ${a.prescription_number} · ${showDateTime(a.created_at)}` },
      {
        table: {
          head: ['Medicine', 'Dose', 'Frequency', 'Duration', 'Instructions'],
          widths: [0.28, 0.14, 0.18, 0.15, 0.25],
          rows: a.items.map((it) => [it.medicine_name, it.dose, it.frequency, it.duration, it.instructions || '–'])
        }
      },
      ...(a.advice ? [{ p: a.advice }] : [])
    ]),
    { lines: [sign || 'Dentist'] }
  ];
  return renderPdf({ clinic, title: `Prescription ${rx.prescription_number}`, subtitle: clinic.reg_number ? `Clinic Reg. ${clinic.reg_number}` : '', blocks });
}
