/** Odontogram in FDI World Dental Federation notation + extra teeth (S1..S8). Append-only history. */
import * as db from '../db.js';
import { id } from '../lib/ids.js';
import { nowIso } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { UserError } from '../domain.js';

export const CONDITIONS = {
  healthy: 'Healthy',
  cavity: 'Cavity / Caries',
  filled: 'Filled',
  crown: 'Crown',
  rct_needed: 'RCT required',
  rct_done: 'RCT done',
  extracted: 'Extracted',
  missing: 'Missing',
  fractured: 'Fractured',
  implant: 'Implant',
  other: 'Other'
};

export const MARK = {
  healthy: '',
  cavity: 'Ca',
  filled: 'F',
  crown: 'C',
  rct_needed: 'R!',
  rct_done: 'R✓',
  extracted: 'X',
  missing: 'M',
  fractured: 'Fr',
  implant: 'Im',
  other: '?'
};

export const SEVERITIES = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' };
export const TX_STATUS = { planned: 'Planned', in_progress: 'In progress', done: 'Done' };

const range = (q, from, to) => {
  const out = [];
  for (let i = from; from < to ? i <= to : i >= to; i += from < to ? 1 : -1) out.push(`${q}${i}`);
  return out;
};

/** Rows as the dentist faces the patient: patient's right is on the left of the screen. */
export const ARCHES = {
  adult: [[...range(1, 8, 1), ...range(2, 1, 8)], [...range(4, 8, 1), ...range(3, 1, 8)]],
  primary: [[...range(5, 5, 1), ...range(6, 1, 5)], [...range(8, 5, 1), ...range(7, 1, 5)]]
};

const ALL_FDI = new Set(Object.values(ARCHES).flat(2));
export const isTooth = (code) => ALL_FDI.has(String(code));
export const isPrimary = (code) => /^[5-8]/.test(String(code));

export const extraTeeth = (clinicId, patientId, dentitionType = null) => db.all(
  `SELECT e.*, u.name AS by_name FROM tooth_extra e LEFT JOIN users u ON u.id = e.created_by
   WHERE e.clinic_id = ? AND e.patient_id = ? ${dentitionType ? 'AND e.dentition_type = ?' : ''}
   ORDER BY e.created_at, e.rowid`,
  ...(dentitionType ? [clinicId, patientId, dentitionType] : [clinicId, patientId])
);

export function isValidTooth(clinicId, patientId, code) {
  const c = String(code || '');
  if (ALL_FDI.has(c)) return true;
  if (!/^S[1-8]$/.test(c)) return false;
  return !!db.get('SELECT 1 FROM tooth_extra WHERE clinic_id = ? AND patient_id = ? AND tooth_code = ?', clinicId, patientId, c);
}

export const history = (clinicId, patientId) => db.all(
  `SELECT t.*, u.name AS by_name FROM tooth_conditions t LEFT JOIN users u ON u.id = t.recorded_by
   WHERE t.clinic_id = ? AND t.patient_id = ? ORDER BY t.recorded_at DESC, t.rowid DESC`,
  clinicId, patientId
);

/** Latest entry per tooth. */
export function chart(rows) {
  const out = new Map();
  for (const r of rows) if (!out.has(r.tooth_code)) out.set(r.tooth_code, r);
  return out;
}

export function addExtraTooth(clinic, patientId, { dentitionType = 'adult', anchorTooth, positionLabel }, userId, by = {}) {
  const dType = dentitionType === 'primary' ? 'primary' : 'adult';
  const anchor = String(anchorTooth || '').trim();
  const validAnchors = new Set(ARCHES[dType].flat());
  if (!validAnchors.has(anchor)) throw new UserError('Choose a valid neighbouring tooth.');
  const pos = String(positionLabel || '').trim().slice(0, 80);
  if (!pos) throw new UserError('Describe the position of the extra tooth (e.g. Between 11 and 21).');
  const existing = extraTeeth(clinic.id, patientId);
  const used = new Set(existing.map((e) => e.tooth_code));
  let code = null;
  for (let i = 1; i <= 8; i++) if (!used.has(`S${i}`)) { code = `S${i}`; break; }
  if (!code) throw new UserError('Maximum of 8 extra teeth supported per patient.');
  const eid = id('te_');
  db.run(
    'INSERT INTO tooth_extra (id, clinic_id, patient_id, dentition_type, tooth_code, anchor_tooth, position_label, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    eid, clinic.id, patientId, dType, code, anchor, pos, userId, nowIso()
  );
  audit({ clinicId: clinic.id, ...by.actor, action: 'tooth.extra.add', entity: 'tooth_extra', entityId: eid, meta: { code, anchor, pos } });
  return code;
}

export function record(clinic, patientId, { tooth, condition, severity = '', notes = '', patientNote = '', dentitionType = null }, userId, by = {}) {
  const code = String(tooth || '').trim();
  if (!isValidTooth(clinic.id, patientId, code)) throw new UserError('Choose a tooth.');
  if (!CONDITIONS[condition]) throw new UserError('Choose a condition.');
  const sev = SEVERITIES[severity] ? severity : null;
  const dType = dentitionType === 'primary' || isPrimary(code) ? 'primary' : 'adult';
  const tid = id('th_');
  db.run(
    'INSERT INTO tooth_conditions (id, clinic_id, patient_id, dentition_type, tooth_code, condition, severity, notes, patient_note, recorded_by, recorded_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    tid, clinic.id, patientId, dType, code, condition, sev,
    String(notes || '').trim().slice(0, 500) || null,
    String(patientNote || '').trim().slice(0, 500) || null,
    userId, nowIso()
  );
  audit({ clinicId: clinic.id, ...by.actor, action: 'tooth.record', entity: 'tooth', entityId: tid, meta: { tooth: code, condition } });
  return tid;
}

export const listToothTreatments = (clinicId, patientId) => db.all(
  `SELECT tt.*, u.name AS by_name FROM tooth_treatments tt LEFT JOIN users u ON u.id = tt.recorded_by
   WHERE tt.clinic_id = ? AND tt.patient_id = ? ORDER BY tt.created_at DESC, tt.rowid DESC`,
  clinicId, patientId
);

export function addToothTreatment(clinic, patientId, { tooth, treatmentName, fee = 0, status = 'planned' }, userId, by = {}) {
  const code = String(tooth || '').trim();
  if (!isValidTooth(clinic.id, patientId, code)) throw new UserError('Choose a valid tooth.');
  const name = String(treatmentName || '').trim().slice(0, 120);
  if (!name) throw new UserError('Enter a treatment name.');
  const amount = Math.max(0, Math.round(Number(fee) || 0));
  if (!Number.isFinite(amount) || amount > 10_000_000) throw new UserError('Enter a valid fee.');
  const st = TX_STATUS[status] ? status : 'planned';
  const ttid = id('tt_');
  const now = nowIso();
  db.run(
    'INSERT INTO tooth_treatments (id, clinic_id, patient_id, tooth_code, treatment_name, fee, status, recorded_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ttid, clinic.id, patientId, code, name, amount, st, userId, now, now
  );
  audit({ clinicId: clinic.id, ...by.actor, action: 'tooth.treatment.add', entity: 'tooth_treatment', entityId: ttid, meta: { tooth: code, name, amount } });
  return ttid;
}

export function updateToothTreatmentStatus(clinic, ttid, status, by = {}) {
  if (!TX_STATUS[status]) throw new UserError('Invalid treatment status.');
  const r = db.run('UPDATE tooth_treatments SET status = ?, updated_at = ? WHERE id = ? AND clinic_id = ?', status, nowIso(), ttid, clinic.id);
  if (!r.changes) throw new UserError('Tooth treatment not found.', 404);
  audit({ clinicId: clinic.id, ...by.actor, action: 'tooth.treatment.status', entity: 'tooth_treatment', entityId: ttid, meta: { status } });
}

/** Build structured odontogram payload for 3D WebGL viewer and 2D chart. */
export function buildChartPayload(clinicId, patientId, dentitionType = 'adult', { forPatient = false } = {}) {
  const dType = dentitionType === 'primary' ? 'primary' : 'adult';
  const rows = history(clinicId, patientId);
  const latest = chart(rows);
  const extras = extraTeeth(clinicId, patientId, dType);
  const txs = listToothTreatments(clinicId, patientId);
  const txByTooth = new Map();
  for (const tx of txs) {
    if (!txByTooth.has(tx.tooth_code)) txByTooth.set(tx.tooth_code, []);
    txByTooth.get(tx.tooth_code).push({ id: tx.id, name: tx.treatment_name, fee: tx.fee, status: tx.status, billed: !!tx.invoice_id });
  }

  const baseCodes = ARCHES[dType].flat();
  const makeEntry = (code, extra = null) => {
    const rec = latest.get(code);
    const cond = rec?.condition || 'healthy';
    return {
      code,
      condition: cond,
      label: CONDITIONS[cond] || cond,
      mark: MARK[cond] || '',
      severity: rec?.severity || null,
      patientNote: rec?.patient_note || null,
      ...(forPatient ? {} : { notes: rec?.notes || null, byName: rec?.by_name || null }),
      updatedAt: rec?.recorded_at || null,
      isExtra: !!extra,
      anchorTooth: extra?.anchor_tooth || null,
      positionLabel: extra?.position_label || null,
      treatments: txByTooth.get(code) || []
    };
  };

  const teeth = [
    ...baseCodes.map((c) => makeEntry(c, null)),
    ...extras.map((e) => makeEntry(e.tooth_code, e))
  ];

  return { dentition: dType, forPatient, arches: ARCHES[dType], teeth };
}
