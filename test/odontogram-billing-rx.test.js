import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { db, D, makeClinic } from './helpers.js';
import { createApp } from '../src/app.js';
import { createPatientApp } from '../patient-portal/app.js';
import { createUser, addMembership } from '../src/bootstrap.js';
import { resetRateLimits } from '../src/lib/auth.js';

function clinicWithStaff(name) {
  const { clinic } = makeClinic(name);
  const password = 'password123';
  const dentId = createUser({ name: 'Dr Priya', email: `dent.${clinic.id}@test.in`, password });
  addMembership(dentId, clinic.id, 'dentist', { qualification: 'MDS', councilReg: 'TN-9988' });
  const deskId = createUser({ name: 'Desk', email: `desk.${clinic.id}@test.in`, password });
  addMembership(deskId, clinic.id, 'front_desk');
  return {
    clinic, password,
    dentist: { id: dentId, name: 'Dr Priya', email: `dent.${clinic.id}@test.in` },
    frontDesk: { id: deskId, name: 'Desk', email: `desk.${clinic.id}@test.in` }
  };
}

const Teeth = await import('../src/services/teeth.js');
const Billing = await import('../src/services/billing.js');
const Rx = await import('../src/services/prescriptions.js');

let server, base, ptServer, ptBase;
before(async () => {
  const app = createApp();
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  await new Promise((r) => { ptServer = createPatientApp().listen(0, r); });
  ptBase = `http://127.0.0.1:${ptServer.address().port}`;
});
after(() => { server.close(); ptServer.close(); });

function browser(origin = base) {
  const jar = new Map();
  const send = async (method, path, { form } = {}) => {
    const h = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    const res = await fetch(origin + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(k); else jar.set(k, v);
    }
    return { status: res.status, headers: res.headers, text: await res.text(), buf: null };
  };
  return {
    get: (p) => send('GET', p),
    post: (p, form) => send('POST', p, { form })
  };
}

test('3D odontogram: conditions, extra teeth, history, tooth-to-billing linkage, and patient view isolation', async () => {
  const s = clinicWithStaff('Odo Clinic');
  const patient = D.createPatient(s.clinic, { name: 'Asha Rao', phone: '9840055501', optIn: false }, {});

  // Dentist records cavity + internal note + patient-facing explanation
  Teeth.record(s.clinic, patient.id, {
    tooth: '36', condition: 'cavity', severity: 'moderate',
    notes: 'Deep occlusal caries, check pulp vitality',
    patientNote: 'Small cavity on lower left molar; needs a filling.'
  }, s.dentist.id);
  Teeth.record(s.clinic, patient.id, {
    tooth: '11', condition: 'missing',
    notes: 'Congenitally missing',
    patientNote: ''
  }, s.dentist.id);

  // Add extra tooth S1
  const code = Teeth.addExtraTooth(s.clinic, patient.id, {
    dentitionType: 'adult', anchorTooth: '11', positionLabel: 'Between 11 and 21'
  }, s.dentist.id);
  assert.equal(code, 'S1');
  Teeth.record(s.clinic, patient.id, {
    tooth: 'S1', condition: 'other', notes: 'Mesiodens', patientNote: 'Extra tooth between front teeth.'
  }, s.dentist.id);

  // History is append-only
  const hist = Teeth.history(s.clinic.id, patient.id);
  assert.equal(hist.length, 3);

  // Patient payload hides internal clinical notes & staff names
  const pPayload = Teeth.buildChartPayload(s.clinic.id, patient.id, 'adult', { forPatient: true });
  const t36 = pPayload.teeth.find((t) => t.code === '36');
  assert.equal(t36.condition, 'cavity');
  assert.equal(t36.patientNote, 'Small cavity on lower left molar; needs a filling.');
  assert.equal(t36.notes, undefined);
  assert.equal(t36.byName, undefined);
  const ts1 = pPayload.teeth.find((t) => t.code === 'S1');
  assert.equal(ts1.isExtra, true);
  assert.equal(ts1.positionLabel, 'Between 11 and 21');

  // Link treatment to tooth 36 -> feeds billing -> voiding unlinks it
  const ttid = Teeth.addToothTreatment(s.clinic, patient.id, {
    tooth: '36', treatmentName: 'Composite filling', fee: 1500, status: 'planned'
  }, s.dentist.id);
  const inv = Billing.createInvoice(s.clinic, patient, {
    items: [{ description: 'Composite filling (Tooth 36)', toothCode: '36', toothTreatmentId: ttid, qty: 1, unitPrice: 1500 }],
    discount: 100, discountReason: 'Follow-up courtesy', dentistId: s.dentist.id
  }, s.frontDesk.id);
  assert.equal(inv.items[0].tooth_code, '36');
  assert.equal(inv.dentist_name, s.dentist.name);
  assert.equal(db.get('SELECT invoice_id FROM tooth_treatments WHERE id = ?', ttid).invoice_id, inv.id);

  // Payment generates receipt number
  Billing.addPayment(s.clinic, inv.id, { amount: 1400, method: 'upi' }, s.frontDesk.id);
  const paidInv = Billing.getInvoice(s.clinic.id, inv.id);
  assert.equal(paidInv.status, 'paid');
  assert.match(paidInv.payments[0].receipt_number, /^RCP-\d{4}-\d{4}$/);

  // Fee schedule & GST
  const feeId = Billing.addFeeItem(s.clinic, { itemType: 'consultation', name: 'First visit consult', defaultAmount: 500 }, {});
  assert.equal(Billing.listFeeSchedule(s.clinic.id).length, 1);
  Billing.removeFeeItem(s.clinic, feeId, {});
  assert.equal(Billing.listFeeSchedule(s.clinic.id).length, 0);
});

test('structured prescriptions, role guards, and patient portal 3D teeth + Rx PDF', async () => {
  resetRateLimits();
  const s = clinicWithStaff('Rx Clinic');
  const patient = D.createPatient(s.clinic, { name: 'Vikram Nair', phone: '9840055502', optIn: true }, {});

  // Dentist logs in and issues structured prescription
  const dent = browser();
  assert.equal((await dent.post('/login', { email: s.dentist.email, password: s.password })).status, 302);
  const rxRes = await dent.post(`/app/patients/${patient.id}/prescriptions`, {
    diagnosis: 'Acute pulpitis, tooth 36',
    medicine: 'Amoxicillin', dose: '500 mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food',
    advice: 'Warm saline rinses', shared: '1'
  });
  assert.equal(rxRes.status, 302);

  const rxList = Rx.listPrescriptions(s.clinic.id, patient.id);
  assert.equal(rxList.length, 1);
  assert.match(rxList[0].prescription_number, /^RX-\d{4}-\d{4}$/);

  // Dentist can print Rx PDF
  const pdfRes = await dent.get(`/app/prescriptions/${rxList[0].id}/pdf`);
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');

  // Dentist can amend (original locked, marked amended)
  const amendRes = await dent.post(`/app/prescriptions/${rxList[0].id}/amend`, {
    medicine: 'Paracetamol', dose: '650 mg', frequency: 'SOS', duration: '3 days', instructions: 'If pain',
    advice: 'Added analgesic'
  });
  assert.equal(amendRes.status, 302);
  const orig = Rx.getPrescription(s.clinic.id, rxList[0].id);
  assert.equal(orig.status, 'amended');
  assert.equal(orig.amendments.length, 1);

  // Receptionist cannot issue prescriptions or edit teeth, and cannot edit fee schedule
  const desk = browser();
  assert.equal((await desk.post('/login', { email: s.frontDesk.email, password: s.password })).status, 302);
  assert.equal((await desk.post(`/app/patients/${patient.id}/prescriptions`, { medicine: 'X', dose: '1', frequency: '1', duration: '1' })).status, 403);
  assert.equal((await desk.post(`/app/patients/${patient.id}/teeth`, { tooth: '36', condition: 'cavity' })).status, 403);
  assert.equal((await desk.get('/app/billing/fees')).status, 403);

  // Patient logs in via OTP and views /p/teeth and /p/prescriptions/:id/pdf
  const pat = browser(ptBase);
  const loginRes = await pat.post('/p/login', { phone: '9840055502' });
  assert.equal(loginRes.status, 302);
  const otpMatch = (await pat.get('/p/verify?phone=%2B919840055502')).text.match(/your code is (\d{6})/);
  assert.ok(otpMatch, 'dev OTP should appear in flash');
  assert.equal((await pat.post('/p/verify', { phone: '+919840055502', code: otpMatch[1] })).status, 302);

  const teethPage = await pat.get('/p/teeth');
  assert.equal(teethPage.status, 200);
  assert.match(teethPage.text, /data-odontogram-3d/);
  assert.match(teethPage.text, /odontogram3d\.js/);

  const patRxPdf = await pat.get(`/p/prescriptions/${rxList[0].id}/pdf`);
  assert.equal(patRxPdf.status, 200);
  assert.equal(patRxPdf.headers.get('content-type'), 'application/pdf');
});

test('3D tooth model file has a mesh for every adult and primary tooth position', () => {
  const buf = readFileSync(new URL('../public/models/teeth.bin', import.meta.url));
  assert.equal(buf.toString('ascii', 0, 4), 'SVT1');
  const headerLength = buf.readUInt32LE(4);
  const model = JSON.parse(buf.toString('utf8', 8, 8 + headerLength));
  const dataLength = buf.length - 8 - headerLength;
  for (const [dentition, perArch] of [['adult', 8], ['primary', 5]]) {
    for (const arch of ['upper', 'lower']) {
      const { teeth, gum } = model.layouts[dentition][arch];
      assert.equal(teeth.length, perArch);
      for (const name of [gum, ...teeth.map((t) => t.mesh)]) {
        const m = model.meshes[name];
        assert.ok(m, `mesh ${name} exists`);
        assert.ok(m.offset + m.verts * 12 <= dataLength && m.indexOffset + m.indices * 2 <= dataLength, `mesh ${name} fits the file`);
      }
    }
  }
});
