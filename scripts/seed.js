// Demo data: node scripts/seed.js [--reset]
// Everything here is fictional. Names, numbers and fees are invented for demonstration.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { config } from '../src/config.js';
import * as db from '../src/db.js';

if (config.isProd) { console.error('Refusing to create demo data with NODE_ENV=production.'); process.exit(1); }
if (process.argv.includes('--reset')) {
  for (const f of [config.dbPath, `${config.dbPath}-wal`, `${config.dbPath}-shm`]) fs.rmSync(f, { force: true });
  fs.rmSync(config.filesDir, { recursive: true, force: true });
}
db.open();
if (db.get('SELECT 1 FROM users LIMIT 1')) { console.log('Database already has data. Run `npm run reset` to start over.'); process.exit(0); }

const { createClinic, createUser, addMembership } = await import('../src/bootstrap.js');
const D = await import('../src/domain.js');
const Lab = await import('../src/services/lab.js');
const Consent = await import('../src/services/consent.js');
const Billing = await import('../src/services/billing.js');
const Teeth = await import('../src/services/teeth.js');
const Rx = await import('../src/services/prescriptions.js');
const { approveErasure } = await import('../src/services/deletion.js');
const { id } = await import('../src/lib/ids.js');
const { audit } = await import('../src/lib/audit.js');
const { saveFile } = await import('../src/lib/files.js');
const { renderPdf } = await import('../src/lib/pdf.js');
const { localDate, localToIso, addDaysDate, addDays, addHours, nowIso, addMonthsDate } = await import('../src/lib/dates.js');
const { ARTICLE_TEMPLATES } = await import('../src/lib/articles.js');
const { tick } = await import('../src/scheduler.js');

const nodeEnv = process.env.NODE_ENV;
process.env.NODE_ENV = 'test'; // keep the console WhatsApp provider quiet while seeding
const now = nowIso();
const today = localDate();
const at = (offset, hhmm) => localToIso(addDaysDate(today, offset), hhmm);
const openAt = (offset, hhmm) => { let d = addDaysDate(today, offset); while (new Date(`${d}T12:00:00+05:30`).getUTCDay() === 0) d = addDaysDate(d, 1); return localToIso(d, hhmm); };
const PASSWORD = 'svastha-demo-1';

/** A small scribble as a PNG, standing in for a real signature. */
function scribble(seed = 1) {
  const W = 600, H = 220;
  const px = Buffer.alloc((W * 3 + 1) * H, 255);
  for (let y = 0; y < H; y++) px[y * (W * 3 + 1)] = 0;
  for (let x = 60; x < 540; x++) {
    const y = Math.round(110 + 45 * Math.sin(x / (17 + seed)) * Math.cos(x / 53));
    for (let dy = -2; dy <= 2; dy++) for (let dx = 0; dx < 2; dx++) px.fill(20, (y + dy) * (W * 3 + 1) + 1 + (x + dx) * 3, (y + dy) * (W * 3 + 1) + 1 + (x + dx) * 3 + 3);
  }
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (~c) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}

const logins = [];
function staff(set, role, name, email, clinics, extra = {}) {
  const uid = createUser({ name, email, password: PASSWORD });
  for (const c of clinics) addMembership(uid, c.id, role, extra);
  logins.push([set, role, email]);
  return { id: uid, name };
}
function clinic(opts, o = {}) {
  const c = createClinic(opts);
  db.run('UPDATE clinics SET discover = ?, accent = ?, founding = ?, tagline = ?, setup_done_at = ?, created_at = ? WHERE id = ?',
    o.discover ? 1 : 0, o.accent || 'cobalt', o.founding ? 1 : 0, o.tagline || null, o.setupDone ? now : null, addDays(now, -(o.age || 200)), c.clinicId);
  return { ...D.getClinic(c.clinicId), orgId: c.orgId };
}

const FIRST = ['Divya', 'Imran', 'Farah', 'Suresh', 'Gokul', 'Meera', 'Ravi', 'Anita', 'Joseph', 'Sunita', 'Karthik', 'Lakshmi', 'Nisha', 'Prakash', 'Revathi', 'Mohan', 'Sana', 'Vikram', 'Deepa', 'Harish', 'Kavya', 'Senthil'];
const LAST = ['Narayanan', 'Sheikh', 'Ali', 'Babu', 'Raj', 'Krishnan', 'Iyer', 'Rao', 'Thomas', 'Nair', 'Subramanian', 'Venkat', 'Paul', 'Kumar', 'Mani', 'Das', 'Begum', 'Selvam', 'Menon', 'Pillai', 'Ganesh', 'Murugan'];
let phoneNo = 9000100000;

/** Fill one clinic with enough activity that every screen has something real on it. */
async function populate(c, team, { count = 18, noShowRate = 0.08, seed = 0, quotaUse = 0.2 }) {
  const size = [1, 1.6, 0.9, 2.1, 1.3, 0.7][seed % 6]; // so branches look different from each other
  const money = (n) => Math.round((n * size) / 50) * 50;
  const dentist = team.dentists[0];
  const retain = c.plan === 'retain';
  const patients = Array.from({ length: count }, (_, i) => {
    const n = (i + seed * 5) % FIRST.length;
    return D.createPatient(c, { name: `${FIRST[n]} ${LAST[(n + seed * 3) % LAST.length]}`, phone: String(++phoneNo), lang: ['en', 'ta', 'en', 'hi', 'en'][i % 5], optIn: i % 5 !== 3, dob: `${1962 + ((i * 7) % 50)}-0${1 + (i % 9)}-1${i % 9}` }, { source: 'seed' });
  });
  const [p0, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13] = patients;
  const book = (p, start, reason, status = 'booked', d = dentist) => {
    const aid = id('ap_');
    db.run('INSERT INTO appointments (id, clinic_id, patient_id, dentist_id, starts_at, ends_at, reason, status, source, arrived_at, reminder_sent_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      aid, c.id, p.id, d?.id ?? null, start, addHours(start, 0.5), reason, status, 'front_desk', ['arrived', 'in_consult', 'done'].includes(status) ? start : null, status === 'booked' ? now : null, addDays(start, -3));
    return db.get('SELECT * FROM appointments WHERE id = ?', aid);
  };

  /* history: sets the no-show rate shown in reports and the branch comparison */
  const total = 50, missed = Math.round(total * noShowRate);
  const repeaters = [p9, p10, p11];
  for (let i = 0; i < total; i++) {
    const dentistFor = team.dentists[i % team.dentists.length];
    const slot = at(-1 - (i % 25), `${String(9 + (i % 8)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
    if (i < missed) {
      const who = i < 6 ? repeaters[Math.floor(i / 2) % 3] : patients[(i * 3) % count];
      const a = book(who, slot, 'Visit', 'booked', dentistFor);
      D.recordNoShow(c, a, { reason: ['Unreachable', 'Asked to reschedule', null][i % 3], at: slot });
      db.run("UPDATE tasks SET resolved_at = ?, outcome = 'reached' WHERE clinic_id = ? AND ref_id = ? AND ? > 3", now, c.id, a.id, i);
    } else book(patients[i % count], slot, ['Check-up', 'Cleaning', 'Filling', 'Review'][i % 4], 'done', dentistFor);
  }

  /* today: every queue state */
  book(p0, at(0, '09:30'), 'Check-up and cleaning', 'done');
  book(p1, at(0, '10:00'), 'Tooth pain', 'in_consult');
  book(p2, at(0, '10:30'), 'Scaling', 'arrived');
  book(p3, at(0, '11:30'), 'Review', 'booked');
  book(p4, at(0, '12:00'), 'Filling', 'booked', team.dentists[1] || dentist);
  D.recordNoShow(c, book(p9, at(0, '09:00'), 'Review', 'booked'), { reason: 'Unreachable' });

  /* treatments, including some with no next date */
  const story = (p, name, sittings, fee, done) => {
    const tid = D.createTreatment(c, p, { name, totalSittings: sittings, feePerSitting: fee, dentistId: dentist.id });
    const list = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
    list.slice(0, done).forEach((s, i) => db.run("UPDATE sittings SET status = 'done', done_at = ?, scheduled_at = ? WHERE id = ?", at(-20 + i * 6, '11:00'), at(-20 + i * 6, '11:00'), s.id));
    return { tid, list };
  };
  const t1 = story(p5, 'Root canal', 3, 3500, 1);
  D.scheduleSitting(c, t1.list[1].id, openAt(2, '11:00'));
  const t2 = story(p6, 'Dental implant', 3, 12000, 1);
  db.run("UPDATE sittings SET status = 'missed', scheduled_at = ?, flagged_at = ? WHERE id = ?", at(-2, '15:00'), now, t2.list[1].id);
  D.openTask(c.id, p6.id, 'no_show', 'sitting', t2.list[1].id, 'Did not attend the sitting. Call to rebook.');
  const t3 = story(p7, 'Crown', 2, 4000, 1);
  story(p8, 'Scaling and polishing', 2, 1200, 0);
  const t4 = story(p12, 'Clear aligners', 6, 5000, 2);
  D.scheduleSitting(c, t4.list[2].id, openAt(5, '12:30'));

  /* finished treatments, so completion figures have something to show */
  for (const [i, p] of [p0, p4].slice(0, 1 + (seed % 2)).entries()) {
    const done = story(p, i ? 'Crown' : 'Root canal', 2, 3000, 2);
    db.run("UPDATE treatments SET status = 'completed', completed_at = ? WHERE id = ?", addDays(now, -6 - i), done.tid);
  }

  /* records, with one correction and an attached report */
  const doc = (p, kind, title, body, addendumOf = null) => { const d = id('doc_'); db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, body, shared, created_by, created_at, addendum_of) VALUES (?,?,?,?,?,?,1,?,?,?)', d, c.id, p.id, kind, title, body, dentist.id, addDays(now, -4), addendumOf); return d; };
  const rx = doc(p5, 'prescription', 'After root canal, sitting 1', 'Soft food today. Avoid chewing on the treated side. Take medicines only as prescribed at the visit. Call the clinic if swelling increases.');
  doc(p5, 'prescription', 'Correction: After root canal, sitting 1', 'Correction: the next review is after one week, not two.', rx);
  doc(p1, 'note', 'Examination note', 'Reports sensitivity on the lower left side since Monday. Caries seen on 36. IOPA advised.');
  const att = await renderPdf({ clinic: c, title: 'Sample outside report', blocks: [{ kv: [['Patient', p5.name]] }, { p: 'Fictional report used as demo data.' }] });
  const attId = id('doc_'); db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,1,?,?)', attId, c.id, p5.id, 'report', 'Blood report (sample)', 'application/pdf', saveFile(c.id, att, attId), att.length, dentist.id, addDays(now, -9));

  /* odontogram with clinical notes & patient-friendly explanations */
  const toothData = [
    ['16', 'filled', 'Composite restoration mesial-occlusal', 'Tooth-coloured filling placed'],
    ['26', 'filled', 'Occlusal composite intact', 'Existing filling in good shape'],
    ['36', 'crown', 'PFM crown seated', 'Protective crown over treated tooth'],
    ['48', 'missing', 'Extracted 2024', 'Wisdom tooth removed earlier'],
    ['14', 'rct_needed', 'Deep caries approximating pulp', 'Deep cavity — root canal sitting 2 scheduled']
  ];
  for (const [tooth, condition, notes, patientNote] of toothData) {
    for (const p of [p1, p5]) Teeth.record(c, p.id, { tooth, condition, notes, patientNote }, dentist.id);
  }
  Teeth.record(c, p7.id, { tooth: '26', condition: 'crown', notes: 'Crown prep completed, lab shade sent', patientNote: 'Temporary crown placed; final crown in lab' }, dentist.id);

  /* structured prescriptions (viewable + PDF in patient app) */
  const rxActor = { actor: { actorType: 'staff', actorId: dentist.id } };
  Rx.createPrescription(c, p5, {
    diagnosis: 'Symptomatic irreversible pulpitis — tooth 14',
    advice: 'Soft diet for 48 hours. Avoid chewing on the upper right side until crown placement.',
    items: [
      { medicine: 'Amoxicillin', dose: '500 mg', frequency: '1-0-1 (after food)', duration: '5 days', instructions: 'Complete the full course' },
      { medicine: 'Metronidazole', dose: '400 mg', frequency: '1-0-1 (after food)', duration: '5 days', instructions: '' },
      { medicine: 'Ibuprofen', dose: '400 mg', frequency: 'SOS for pain', duration: '3 days', instructions: 'Take after meals' }
    ],
    shared: true
  }, dentist.id, rxActor);
  Rx.createPrescription(c, p5, {
    diagnosis: 'Post-cleaning gingival maintenance',
    advice: 'Rinse twice daily after brushing for 2 weeks.',
    items: [
      { medicine: 'Chlorhexidine 0.2% Mouthwash', dose: '10 ml', frequency: '1-0-1', duration: '14 days', instructions: 'Do not dilute; wait 30 mins before eating' }
    ],
    shared: true
  }, dentist.id, rxActor);
  Rx.createPrescription(c, p1, {
    diagnosis: 'Dental caries — tooth 36',
    advice: 'Warm saline rinses 3 times daily.',
    items: [
      { medicine: 'Paracetamol', dose: '650 mg', frequency: 'SOS for pain', duration: '3 days', instructions: 'Max 3 tablets per day' }
    ],
    shared: true
  }, dentist.id, rxActor);

  /* consent forms in every state (including pending on p5 for patient portal) */
  const form = (p, key) => Consent.createForm(c, p, dentist.id, { template: key, lang: p.lang === 'ta' ? 'ta' : 'en' }, { actor: { actorType: 'staff', actorId: dentist.id } });
  form(p1, 'rct');
  form(p5, 'crown');
  const signed = form(p5, 'rct');
  await Consent.signDigitally(c, signed.id, { signature: `data:image/png;base64,${scribble(seed).toString('base64')}`, signerName: p5.name, signerRelation: Consent.isMinor(p5.dob) ? 'Parent' : '', understood: '1' }, 'digital_tablet', { actor: { actorType: 'staff', actorId: dentist.id } });
  const paper = form(p7, 'crown');
  Consent.uploadScan(c, paper.id, await Consent.printable(c, paper), team.desk.id, { actor: { actorType: 'staff', actorId: team.desk.id } });

  /* lab orders in every status */
  if (team.lab) {
    const who = { actor: { actorType: 'staff', actorId: dentist.id } };
    const tech = { actor: { actorType: 'staff', actorId: team.lab.id } };
    const order = (p, testType, urgency, tooth) => Lab.createOrder(c, p, dentist.id, { testType, urgency, tooth, instructions: 'See chart.' }, who);
    order(p1, 'IOPA X-ray', 'urgent', '36');
    Lab.startOrder(c, order(p7, 'Crown shade and impression', 'routine', '26').id, tech);
    for (const [p, type, findings] of [[p5, 'OPG', 'Panoramic view recorded. Periapical radiolucency near 46. No other gross abnormality noted.'], [p3, 'Blood sugar / HbA1c', 'HbA1c 6.1 percent (sample value).']]) {
      const o = order(p, type, 'routine', ''); Lab.startOrder(c, o.id, tech); await Lab.completeOrder(c, o.id, findings, team.lab, tech);
    }
    Lab.rejectOrder(c, order(p2, 'Denture work', 'routine', '').id, 'Impression distorted. Please take it again.', tech);
  }

  /* bills and expenses */
  patients.slice(0, 10).forEach((p, i) => {
    const inv = Billing.createInvoice(c, p, { items: [{ description: ['Consultation', 'Scaling', 'Filling', 'Root canal sitting', 'Crown'][i % 5], qty: 1, unitPrice: money([900, 2200, 3200, 5500, 9000][i % 5]) }], discount: 0 }, team.desk.id);
    if (i % 4 !== 3) Billing.addPayment(c, inv.id, { amount: i % 4 === 2 ? Math.round(inv.total / 2) : inv.total, method: ['upi', 'cash', 'card'][i % 3] }, team.desk.id);
  });
  const p5Inv2 = Billing.createInvoice(c, p5, { items: [{ description: 'Root canal sitting 1 & X-ray', qty: 1, unitPrice: money(4500) }], discount: 0 }, team.desk.id);
  Billing.addPayment(c, p5Inv2.id, { amount: Math.round(p5Inv2.total / 2), method: 'upi' }, team.desk.id);
  for (const [category, amount, back] of [['Rent', 18000, 0], ['Dental materials', 6400, 0], ['Salaries', 22000, 1], ['Utilities', 3100, 1], ['Rent', 18000, 1]]) {
    const date = back ? addMonthsDate(today, -back) : today;
    Billing.addExpense(c, { date, category, amount: money(amount * 0.4), description: 'Sample entry' }, team.owner.id);
  }

  /* equipment condition & service schedule (tailored per clinic/branch) */
  const eqBySeed = {
    0: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'working', addDaysDate(today, -35), addDaysDate(today, 55), 'Kaveri MedTech', '+919840211000', 'Hydraulics serviced'],
      ['Autoclave Class B', 'sterilization', 'Sterilization Room', 'working', addDaysDate(today, -60), addDaysDate(today, 30), 'SterilCare India', '+919840033220', null],
      ['Air Compressor', 'compressor', 'Utility Bay', 'needs_service', addDaysDate(today, -95), addDaysDate(today, -5), 'Kaveri Air Systems', '+919840055440', 'Pressure switch check overdue']
    ],
    1: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'working', addDaysDate(today, -45), addDaysDate(today, 45), 'Ramesh Dental Tech', '+919840022110', 'Routine hydraulic check ok'],
      ['Dental Chair 2', 'chair', 'Operatory 2', 'needs_service', addDaysDate(today, -80), addDaysDate(today, 5), 'Ramesh Dental Tech', '+919840022110', 'Foot pedal sticking; technician booked for Friday'],
      ['Autoclave Class B', 'sterilization', 'Sterilization Room', 'working', addDaysDate(today, -88), addDaysDate(today, 2), 'SterilCare India', '+919840033220', 'Monthly spore test due this week'],
      ['RVG X-Ray Sensor', 'imaging', 'Operatory 1', 'working', addDaysDate(today, -30), addDaysDate(today, 60), 'Surya Imaging', '+919840044330', null],
      ['Air Compressor', 'compressor', 'Utility Bay', 'working', addDaysDate(today, -20), addDaysDate(today, 70), 'Kaveri Air Systems', '+919840055440', null]
    ],
    2: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'working', addDaysDate(today, -25), addDaysDate(today, 65), 'Ramesh Dental Tech', '+919840022110', null],
      ['RVG X-Ray Sensor', 'imaging', 'Operatory 1', 'needs_service', addDaysDate(today, -70), addDaysDate(today, 4), 'Surya Imaging', '+919840044330', 'USB cable intermittent']
    ],
    3: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'working', addDaysDate(today, -15), addDaysDate(today, 75), 'Metro MedEquip', '+919840311220', null],
      ['Dental Chair 2', 'chair', 'Operatory 2', 'working', addDaysDate(today, -40), addDaysDate(today, 50), 'Metro MedEquip', '+919840311220', null],
      ['OPG Panoramic Unit', 'imaging', 'X-Ray Bay', 'working', addDaysDate(today, -50), addDaysDate(today, 40), 'Surya Imaging', '+919840044330', 'AERB calibration valid'],
      ['Autoclave Class B', 'sterilization', 'Sterilization Room', 'working', addDaysDate(today, -30), addDaysDate(today, 60), 'SterilCare India', '+919840033220', null]
    ],
    4: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'working', addDaysDate(today, -20), addDaysDate(today, 70), 'Metro MedEquip', '+919840311220', null],
      ['Ultrasonic Scaler', 'handpiece', 'Operatory 2', 'needs_service', addDaysDate(today, -85), addDaysDate(today, 3), 'Metro MedEquip', '+919840311220', 'Handpiece tip worn; replacement ordered']
    ],
    5: [
      ['Dental Chair 1', 'chair', 'Operatory 1', 'out_of_order', addDaysDate(today, -92), addDaysDate(today, -2), 'Metro MedEquip', '+919840311220', 'Hydraulic leak — do not book Chair 1'],
      ['Autoclave Class B', 'sterilization', 'Sterilization Room', 'working', addDaysDate(today, -18), addDaysDate(today, 72), 'SterilCare India', '+919840033220', null],
      ['Air Compressor', 'compressor', 'Utility Bay', 'working', addDaysDate(today, -22), addDaysDate(today, 68), 'Kaveri Air Systems', '+919840055440', null]
    ]
  };
  for (const [name, category, location, status, lastOn, nextDue, vName, vPhone, note] of (eqBySeed[seed] || eqBySeed[1])) {
    db.run(
      `INSERT INTO equipment (id, clinic_id, name, category, location, status, last_serviced_on, next_service_due, vendor_name, vendor_phone, note, updated_by, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id('eq_'), c.id, name, category, location, status, lastOn, nextDue, vName, vPhone, note, team.desk.id, now, now
    );
  }

  if (retain) {
    /* a sitting that asked to move, one without consent */
    const t5 = story(p13, 'Root canal', 3, 4000, 1);
    db.run("UPDATE sittings SET status = 'reschedule_requested', flagged_at = ? WHERE id = ?", now, t5.list[1].id);
    D.openTask(c.id, p13.id, 'reschedule', 'sitting', t5.list[1].id, 'Asked to reschedule. Offer new times.');
    /* post-op flags */
    for (const [p, what] of [[p2, 'extraction'], [p12, 'wisdom tooth extraction']]) {
      const po = D.createPostop(c, p, what, addHours(now, -26));
      db.run("UPDATE postops SET sent_at = ?, reply = '2', flagged = 1 WHERE id = ?", addHours(now, -2), po);
      D.openTask(c.id, p.id, 'postop_flag', 'postop', po, `Reported pain or swelling after ${what}. Call today.`);
    }
    const ok = D.createPostop(c, p0, 'filling', addDays(now, -5));
    db.run("UPDATE postops SET sent_at = ?, reply = '1' WHERE id = ?", addDays(now, -4), ok);
    /* recalls: upcoming and lapsed */
    const rules = db.all('SELECT * FROM recall_rules WHERE clinic_id = ? ORDER BY interval_months', c.id);
    for (const [i, p] of patients.slice(13).entries()) {
      const rid = id('rl_'); const lapsed = i % 3 === 0;
      db.run('INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on, status, lapsed_at) VALUES (?,?,?,?,?,?,?)', rid, c.id, p.id, rules[i % 2].id, addDaysDate(today, lapsed ? -60 : 10 + i * 9), lapsed ? 'lapsed' : 'pending', lapsed ? addDays(now, -30) : null);
      if (lapsed) D.openTask(c.id, p.id, 'lapsed_recall', 'recall', rid, `${rules[i % 2].label} overdue. No booking after the reminder.`);
    }
    const history = [[-150, 'sitting', 3500], [-140, 'recall', 800], [-120, 'sitting', 12000], [-100, 'recall', 800], [-80, 'sitting', 5000], [-55, 'recall', 800], [-40, 'sitting', 12000], [-28, 'sitting', 4000], [-9, 'recall', 800], [-4, 'sitting', 3500]];
    for (const [d, kind, amount] of history.slice(seed % 3)) db.run('INSERT INTO recoveries (id, clinic_id, patient_id, kind, amount, created_at) VALUES (?,?,?,?,?,?)', id('rc_'), c.id, p0.id, kind, money(amount), addDays(now, d));
  }

  /* message log up to the wanted share of the monthly quota */
  const monthStart = localToIso(`${today.slice(0, 7)}-01`, '09:00');
  const span = Math.max(1, Date.parse(now) - Date.parse(monthStart));
  const n = Math.round(c.message_quota * quotaUse);
  db.tx(() => { for (let i = 0; i < n; i++) { const p = patients[i % count];
    db.run("INSERT INTO messages (id, clinic_id, patient_id, direction, template, lang, body, status, created_at) VALUES (?,?,?,'out','appt_reminder',?,?,'sent',?)", id('m_'), c.id, p.id, p.lang, `Reminder: your appointment at ${c.name} (sample).`, new Date(Date.parse(monthStart) + (span * i) / n).toISOString()); } });

  /* website and education */
  if (c.discover) db.run('UPDATE sites SET about = ?, services_json = ?, published = ?, updated_at = ? WHERE clinic_id = ?', `${c.name} is a dental practice in ${c.city}. Our dentists treat adults and children and see patients by appointment.`,
    JSON.stringify([{ name: 'Check-up and cleaning', fee_min: 600, fee_max: 1500 }, { name: 'Tooth-coloured filling', fee_min: 1000, fee_max: 3000 }, { name: 'Root canal treatment', fee_min: 3500, fee_max: 9000 }, { name: 'Dental implant (per tooth)', fee_min: 25000, fee_max: 60000 }]),
    D.dentists(c.id).every((d) => d.qualification && d.council_reg) ? 1 : 0, now, c.id);
  else db.run('UPDATE sites SET services_json = ? WHERE clinic_id = ?', JSON.stringify([{ name: 'Check-up and cleaning', fee_min: 500, fee_max: 1200 }]), c.id);
  if (retain || c.discover) for (const [i, t] of ARTICLE_TEMPLATES.slice(0, 4).entries()) {
    const approved = i < 2 && dentist.qualified;
    db.run('INSERT INTO articles (id, clinic_id, template_key, slug, title, body, status, approved_by, approved_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', id('ar_'), c.id, t.key, t.key, t.title, t.body, approved ? 'approved' : 'draft', approved ? dentist.id : null, approved ? now : null, now);
  }

  /* households sharing one phone (p0 + p5 so patient demo 9000100022 has a family switcher) */
  D.createPatient(c, { name: `${p0.name.split(' ')[0]} Junior`, phone: p0.phone, dob: '2017-04-02', optIn: true }, { source: 'seed' });
  D.createPatient(c, { name: `Ananya ${p5.name.split(' ')[1] || 'Kumar'}`, phone: p5.phone, dob: '2018-08-14', optIn: true }, { source: 'seed' });
  const del = D.openTask(c.id, p8.id, 'erasure_request', 'patient', p8.id, 'Patient asked for their data to be deleted. The owner approves, then the admin erases.');
  if (seed === 1) approveErasure(c, del, team.owner.id, { actor: { actorType: 'staff', actorId: team.owner.id } });

  for (const [who, action] of [[team.admin, 'branding.update'], [team.admin, 'templates.save'], [team.owner, 'settings.update'], [dentist, 'document.create'], [team.desk, 'appointment.book'], ...(team.lab ? [[team.lab, 'lab.complete']] : [])])
    audit({ clinicId: c.id, actorType: 'staff', actorId: who.id, action });
  audit({ clinicId: c.id, actorType: 'staff', actorId: team.admin.id, action: 'record.delete', entity: 'appointment', entityId: 'ap_sample', meta: { reason: 'Duplicate test entry' } });
}

/* ---------- Set 1: one clinic, owner is not a dentist, Core ---------- */
const kaveri = clinic({ orgName: 'Kaveri Dental', name: 'Kaveri Dental Care', slug: 'kaveri-dental', city: 'Trichy', address: '8, Salai Road, Thillai Nagar, Trichy 620018', phone: '+919840200100', plan: 'core' }, { accent: 'teal', age: 60 });
const k = {
  admin: staff(1, 'admin', 'Svastha Setup (Kaveri)', 'admin@kaveri-demo.test', [kaveri]),
  owner: staff(1, 'owner', 'Ramesh Kaveri', 'owner@kaveri-demo.test', [kaveri]),
  dentists: [{ ...staff(1, 'dentist', 'Dr. Shalini Devi', 'dentist@kaveri-demo.test', [kaveri], { qualification: 'BDS', councilReg: 'TN-22841' }), qualified: true }],
  desk: staff(1, 'front_desk', 'Mala R', 'desk@kaveri-demo.test', [kaveri])
};
await populate(kaveri, k, { count: 16, noShowRate: 0.12, seed: 0 });

/* ---------- Set 2: two branches, owner is a dentist, Retain, in-house lab ---------- */
const sun = clinic({ orgName: 'Sunrise Dental Group', name: 'Sunrise Dental Clinic', slug: 'sunrise-dental', city: 'Chennai', address: '14, Lake View Road, Mylapore, Chennai 600004', phone: '+914424991234', plan: 'retain' }, { discover: true, founding: true, tagline: 'General and specialist dentistry in Mylapore', age: 300 });
const anna = clinic({ orgId: sun.orgId, name: 'Sunrise Dental Anna Nagar', slug: 'sunrise-anna-nagar', city: 'Chennai', address: '22, 2nd Avenue, Anna Nagar, Chennai 600040', phone: '+914426281200', plan: 'retain' }, { discover: true, age: 100 });
const sunAdmin = staff(2, 'admin', 'Svastha Setup (Sunrise)', 'admin@sunrise-demo.test', [sun, anna]);
const priya = staff(2, 'owner', 'Dr. Priya Raman', 'priya@sunrise-demo.test', [sun, anna], { qualification: 'BDS, MDS (Endodontics)', councilReg: 'TN-31877', isDentist: true });
const arun = staff(2, 'dentist', 'Dr. Arun Menon', 'arun@sunrise-demo.test', [sun], { qualification: 'BDS, MDS (Orthodontics)', councilReg: 'TN-40212' });
const neha = staff(2, 'dentist', 'Dr. Neha Joseph', 'neha@sunrise-demo.test', [anna]);
const sunLab = staff(2, 'lab', 'Bala Lab', 'lab@sunrise-demo.test', [sun]);
db.run("UPDATE users SET prefs_json = ? WHERE id = ?", JSON.stringify({ labFooter: 'Sunrise in-house lab, bench 1', urgentSound: true }), sunLab.id);
await populate(sun, { admin: sunAdmin, owner: priya, dentists: [{ ...priya, qualified: true }, arun], desk: staff(2, 'front_desk', 'Kavitha S', 'desk@sunrise-demo.test', [sun]), lab: sunLab }, { count: 22, noShowRate: 0.07, seed: 1, quotaUse: 0.72 });
await populate(anna, { admin: sunAdmin, owner: priya, dentists: [neha, priya], desk: staff(2, 'front_desk', 'Revathi K', 'desk.annanagar@sunrise-demo.test', [anna]) }, { count: 15, noShowRate: 0.16, seed: 2 });

/* ---------- Set 3: three branches, owner is not a dentist, in-house lab ---------- */
const m1 = clinic({ orgName: 'Metro Smile', name: 'Metro Smile T.Nagar', slug: 'metro-smile-tnagar', city: 'Chennai', address: '41, Usman Road, T.Nagar, Chennai 600017', phone: '+919840300100', plan: 'retain' }, { discover: true, accent: 'plum', setupDone: true, age: 400 });
const m2 = clinic({ orgId: m1.orgId, name: 'Metro Smile Adyar', slug: 'metro-smile-adyar', city: 'Chennai', address: '5, 1st Main Road, Adyar, Chennai 600020', phone: '+919840300200', plan: 'retain' }, { accent: 'plum', setupDone: true, age: 220 });
const m3 = clinic({ orgId: m1.orgId, name: 'Metro Smile Velachery', slug: 'metro-smile-velachery', city: 'Chennai', address: '117, Velachery Main Road, Chennai 600042', phone: '+919840300300', plan: 'retain' }, { accent: 'plum', age: 90 });
const all3 = [m1, m2, m3];
const mAdmin = staff(3, 'admin', 'Svastha Setup (Metro)', 'admin@metro-demo.test', all3);
const mOwner = staff(3, 'owner', 'Sanjay Mehta', 'owner@metro-demo.test', all3);
const mLab = staff(3, 'lab', 'Usha Lab', 'lab@metro-demo.test', [m1]);
const doc = (name, email, c, reg) => ({ ...staff(3, 'dentist', name, email, [c], { qualification: 'BDS', councilReg: reg }), qualified: true });
const d1 = doc('Dr. Vivek Anand', 'vivek@metro-demo.test', m1, 'TN-50101'), d2 = doc('Dr. Rekha Sundar', 'rekha@metro-demo.test', m1, 'TN-50102'), d3 = doc('Dr. Faisal Ahmed', 'faisal@metro-demo.test', m2, 'TN-50103'), d4 = doc('Dr. Mary Kurian', 'mary@metro-demo.test', m3, 'TN-50104');
for (const [c, ds, rate, seed, lab] of [[m1, [d1, d2], 0.06, 3, mLab], [m2, [d3], 0.15, 4], [m3, [d4], 0.26, 5]])
  await populate(c, { admin: mAdmin, owner: mOwner, dentists: ds, desk: staff(3, 'front_desk', `Reception ${c.name.split(' ').pop()}`, `desk.${c.slug.split('-').pop()}@metro-demo.test`, [c]), lab }, { count: 17, noShowRate: rate, seed });

await tick(); // let the engine send whatever is due
process.env.NODE_ENV = nodeEnv;

const patient = db.get("SELECT p.name, p.phone FROM consent_forms f JOIN patients p ON p.id = f.patient_id WHERE f.clinic_id = ? AND f.status = 'signed_digital'", sun.id);
console.log(`
Demo data created. Every password is ${PASSWORD}

  Staff sign-in   http://localhost:${config.port}/login`);
const title = { 1: 'Set 1: Kaveri (Core, one branch, non-dentist owner)', 2: 'Set 2: Sunrise (Retain, two branches, dentist owner, lab)', 3: 'Set 3: Metro Smile (Retain, three branches, lab)' };
for (const s of [1, 2, 3]) { console.log(`\n  ${title[s]}`); for (const [, role, email] of logins.filter((l) => l[0] === s)) console.log(`    ${role.padEnd(11)} ${email}`); }
console.log(`
  Patient app     ${config.patientPortalUrl}/p/login   (phone ${patient.phone.slice(3)} is ${patient.name})
  Clinic site     http://localhost:${config.port}/c/sunrise-dental
  Online booking  http://localhost:${config.port}/c/sunrise-dental/book
`);
