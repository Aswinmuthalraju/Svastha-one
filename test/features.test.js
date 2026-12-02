import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { db, D, makeClinic, makePatient, futureWeekday } from './helpers.js';
const { createApp } = await import('../src/app.js');
const { createPatientApp } = await import('../patient-portal/app.js');
const { createUser, addMembership } = await import('../src/bootstrap.js');
const { tick } = await import('../src/scheduler.js');
const { sentLog } = await import('../src/lib/whatsapp/console.js');
const { mailLog } = await import('../src/lib/mail.js');
const { localToIso, addDays, localDate, addMonthsDate } = await import('../src/lib/dates.js');
const { resetRateLimits, signFileLink } = await import('../src/lib/auth.js');
const { config } = await import('../src/config.js');
const { quote, monthlyPrice, withGst } = await import('../src/lib/pricing.js');
const { capsFor, canApprove } = await import('../src/lib/roles.js');
const Lab = await import('../src/services/lab.js');
const Consent = await import('../src/services/consent.js');
const Billing = await import('../src/services/billing.js');
const { detectIntent } = await import('../src/services/receptionist.js');
const { deleteRecord } = await import('../src/services/deletion.js');
const { readFile } = await import('../src/lib/files.js');

let server, base, ptServer, ptBase;
before(async () => {
  await new Promise((r) => { server = createApp().listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  await new Promise((r) => { ptServer = createPatientApp().listen(0, r); });
  ptBase = `http://127.0.0.1:${ptServer.address().port}`;
});
after(() => { server.close(); ptServer.close(); });

let seq = 0;
function person(clinic, role, extra = {}) {
  const email = `${role}${++seq}@feature.test`;
  const uid = createUser({ name: `${role} ${seq}`, email, password: 'a-long-password' });
  addMembership(uid, clinic.id, role, extra);
  return { id: uid, email, name: `${role} ${seq}` };
}
async function session(email, origin = base) {
  resetRateLimits();
  const jar = new Map();
  const send = async (method, p, { form, raw, headers = {} } = {}) => {
    const h = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers };
    if (form) h['content-type'] = 'application/x-www-form-urlencoded';
    const res = await fetch(origin + p, { method, headers: h, redirect: 'manual', body: form ? new URLSearchParams(form).toString() : raw });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    res.body_ = Buffer.from(await res.arrayBuffer()); res.text_ = res.body_.toString();
    return res;
  };
  if (email) await send('POST', '/login', { form: { email, password: 'a-long-password' } });
  return { get: (p, o) => send('GET', p, o), post: (p, form = {}) => send('POST', p, { form }), send, jar };
}
/** A PNG large enough to count as a drawn signature. */
function signature() {
  const W = 120, H = 60, px = Buffer.alloc((W * 3 + 1) * H);
  for (let i = 0; i < px.length; i++) px[i] = i % (W * 3 + 1) ? (i * 7919) % 256 : 0;
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (~c) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const s = Buffer.alloc(4); s.writeUInt32BE(crc(body)); return Buffer.concat([l, body, s]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]).toString('base64')}`;
}

test('prices match the price sheet', () => {
  assert.equal(quote({ plan: 'core' }).total, 5899);
  assert.equal(quote({ plan: 'retain' }).total, 6489);
  assert.equal(quote({ plan: 'retain', founding: true }).total, 5309);
  assert.equal(quote({ plan: 'core', founding: true }).total, 4719);
  assert.equal(quote({ plan: 'core', branchIndex: 1 }).total, 3893);
  assert.equal(quote({ plan: 'retain', branchIndex: 2 }).total, 3893);
  assert.equal(quote({ plan: 'retain', cycle: 'yearly' }).total, 64888);
  assert.equal(quote({ plan: 'core', branchIndex: 2, cycle: 'yearly' }).total, 33028);
  assert.equal(monthlyPrice('retain', 0) + monthlyPrice('retain', 1), 9298);
  assert.equal(monthlyPrice('core', 1, true), 3299, 'founding price is first branch only');
  assert.equal(withGst(9298), 10972);
});

test('role matrix: clinical work needs a dentist, deletion needs the admin', () => {
  const caps = (role, o = {}) => capsFor({ role, ...o });
  for (const role of ['owner', 'dentist', 'front_desk', 'lab']) assert.ok(!caps(role).has('delete'), `${role} cannot delete`);
  assert.ok(caps('admin').has('delete'));
  assert.ok(!caps('admin').has('clinical') && !caps('owner').has('clinical') && !caps('front_desk').has('clinical'));
  assert.ok(caps('dentist').has('clinical') && caps('owner', { is_dentist: 1 }).has('clinical'));
  assert.deepEqual([...caps('lab')].sort(), ['lab_process', 'lab_view']);
  assert.ok(!canApprove({ role: 'owner', is_dentist: 0, qualification: 'BDS' }));
  assert.ok(!canApprove({ role: 'dentist', qualification: null }));
});

test('a no-show leaves a permanent trail and a call to rebook', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Nina', phone: '9840000101' });
  const date = futureWeekday(3);
  const a = D.bookAppointment(clinic, p, { startsAt: localToIso(date, '10:00') });
  D.advanceAppointment(clinic, a.id, 'no_show', {}, { reason: 'Unreachable' });
  assert.equal(D.noShowCount(clinic.id, p.id), 1);
  assert.equal(D.openTasks(clinic.id)[0].kind, 'no_show');
  const b = D.bookAppointment(clinic, p, { startsAt: localToIso(date, '11:00') });
  D.advanceAppointment(clinic, b.id, 'no_show');
  const r = D.report(clinic.id, '2000-01-01');
  assert.equal(r.repeat.length, 1);
  assert.equal(r.repeat[0].count, 2);
  assert.equal(D.noShowBand(0.05), 'ok'); assert.equal(D.noShowBand(0.15), 'warn'); assert.equal(D.noShowBand(0.25), 'alert');
});

test('Core clinics get the day-before reminder but none of the Retain engine', async () => {
  const { clinic } = makeClinic('Core Only', 'core');
  const p = makePatient(clinic, { name: 'Core Patient', phone: '9840000202' });
  const tid = D.createTreatment(clinic, p, { name: 'Root canal', totalSittings: 2, feePerSitting: 1000 });
  const s = db.get('SELECT id FROM sittings WHERE treatment_id = ? AND seq = 1', tid);
  const date = futureWeekday(4);
  D.scheduleSitting(clinic, s.id, localToIso(date, '11:00'));
  await tick(addDays(localToIso(date, '12:00'), -2));
  assert.equal(db.get("SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND template = 'sitting_reminder'", clinic.id).n, 0);
  await tick(addDays(localToIso(date, '12:00'), -1)); // within 24 hours of the visit
  assert.equal(db.get("SELECT COUNT(*) AS n FROM messages WHERE clinic_id = ? AND template = 'appt_reminder'", clinic.id).n, 1);
  assert.equal(D.openTasks(clinic.id).length, 0);
  assert.throws(() => D.createPostop(clinic, p, 'extraction'), /Retain/);
  const owner = db.get('SELECT u.email FROM users u JOIN memberships m ON m.user_id = u.id WHERE m.clinic_id = ?', clinic.id);
  resetRateLimits();
  const web = await session(); await web.post('/login', { email: owner.email, password: 'password123' });
  for (const p2 of ['/app/calls', '/app/recalls', '/app/content']) assert.equal((await web.get(p2)).status, 402, p2);
  assert.equal((await web.get('/app')).status, 200);
});

test('receptionist answers facts, never medicine, and hands symptoms to a person', async () => {
  assert.equal(detectIntent('what are your timings?'), 'hours');
  assert.equal(detectIntent('how much is this, my tooth pain is bad'), 'medical');
  assert.equal(detectIntent('பல் வலி'), 'medical');
  assert.equal(detectIntent('where is the clinic'), 'address');
  const { clinic } = makeClinic();
  makePatient(clinic, { name: 'Rita', phone: '9840000303' });
  let r = await D.handleInbound('9840000303', 'What time do you open?');
  assert.equal(r.action, 'answered_hours');
  assert.match(sentLog.at(-1).body, /Monday: 09:30 to 18:00/);
  r = await D.handleInbound('9840000303', 'My jaw is swollen, which tablet should I take?');
  assert.equal(r.action, 'handoff');
  assert.match(sentLog.at(-1).body, /cannot give medical advice/);
  assert.equal(D.openTasks(clinic.id)[0].kind, 'enquiry');
  r = await D.handleInbound('9840000303', '1pm works?');
  assert.notEqual(r.action, 'confirmed', 'free text is never read as a 1 or 2 answer');
});

test('lab: order bound to the patient, published as a PDF, delivered or queued for printing', async () => {
  const { clinic, uid } = makeClinic();
  const tech = person(clinic, 'lab');
  const desk = person(clinic, 'front_desk');
  const yes = makePatient(clinic, { name: 'Opted In', phone: '9840000401' });
  const no = makePatient(clinic, { name: 'Not Opted', phone: '9840000402', optIn: false });
  const first = Lab.createOrder(clinic, yes, uid, { testType: 'OPG', urgency: 'urgent' });
  assert.match(first.order_code, /^LAB-\d{4}-0001$/);
  assert.throws(() => Lab.createOrder(clinic, yes, desk.id, { testType: 'OPG' }), /Only a dentist/);
  assert.throws(() => Lab.createOrder(clinic, yes, uid, { testType: 'OPG', tooth: '99' }), /FDI/);
  const lab = await session(tech.email);
  const queue = await lab.get('/app/lab');
  assert.match(queue.text_, /Opted In/);
  for (const p of ['/app/patients', `/app/patients/${yes.id}`, '/app/billing', '/app/reports', '/app/messages', '/app/settings', '/app/api/slots?date=2030-01-01']) assert.equal((await lab.get(p)).status, 403, `lab blocked from ${p}`);
  assert.equal((await lab.get('/app')).headers.get('location'), '/app/lab');
  await lab.post(`/app/lab/${first.id}/start`);
  let r = await lab.send('POST', `/app/lab/${first.id}/files`, { raw: Buffer.from('%PDF-1.4 scan'), headers: { 'x-title': 'Scan', 'x-requested-with': 'upload' } });
  assert.equal(r.status, 200);
  assert.equal(db.get('SELECT shared FROM documents WHERE lab_order_id = ?', first.id).shared, 0, 'not visible to the patient before publishing');
  await lab.post(`/app/lab/${first.id}/complete`, { summary: 'No abnormality noted.' });
  const done = db.get('SELECT * FROM lab_orders WHERE id = ?', first.id);
  assert.equal(done.status, 'completed');
  assert.equal(done.delivery, 'sent');
  assert.match(sentLog.at(-1).mediaUrl, /\/files\//);
  const doc = db.get('SELECT * FROM documents WHERE id = ?', done.result_pdf_doc_id);
  assert.equal(doc.shared, 1);
  assert.equal(readFile(doc.path).subarray(0, 4).toString(), '%PDF');
  assert.equal(fs.readFileSync(path.join(config.filesDir, doc.path)).subarray(0, 4).toString(), 'SVE1', 'encrypted on disk');
  const served = await (await session()).get(signFileLink(doc.id, 5));
  assert.equal(served.body_.subarray(0, 4).toString(), '%PDF');
  const second = Lab.createOrder(clinic, no, uid, { testType: 'IOPA X-ray' });
  Lab.startOrder(clinic, second.id);
  const out = await Lab.completeOrder(clinic, second.id, 'Findings.', { id: tech.id, name: tech.name });
  assert.equal(out.delivery, 'print');
  Lab.markHandedOver(clinic, second.id);
  await assert.rejects(Lab.completeOrder(clinic, second.id, 'Again', { id: tech.id, name: tech.name }));
});

test('consent: signed on a phone link, locked afterwards; paper scan path; guardians for minors', async () => {
  const { clinic, uid } = makeClinic();
  const desk = person(clinic, 'front_desk');
  const adult = makePatient(clinic, { name: 'Adult Patient', phone: '9840000501', dob: '1990-01-01' });
  const child = makePatient(clinic, { name: 'Child Patient', phone: '9840000502', dob: addMonthsDate(localDate(), -120) });
  const f = Consent.createForm(clinic, adult, uid, { template: 'rct', lang: 'ta' });
  assert.match(f.risks_text, /[஀-௿]/);
  assert.throws(() => Consent.createForm(clinic, adult, desk.id, { template: 'rct' }), /Only a dentist/);
  const web = await session(desk.email);
  assert.equal((await web.post(`/app/patients/${adult.id}/consent`, { template: 'rct' })).status, 403);
  const printed = await web.get(`/app/consent/${f.id}/print.pdf`);
  assert.equal(printed.body_.subarray(0, 4).toString(), '%PDF');
  const linkPage = await web.post(`/app/consent/${f.id}/link`);
  const token = /\/p\/consent\/([\w-]+)/.exec(linkPage.text_)[1];
  assert.match(linkPage.text_, /<svg/);
  const phone = await session(null, ptBase);
  assert.equal((await phone.get(`/p/consent/${token}`)).status, 200);
  assert.equal((await phone.get('/p/consent/wrong-token')).status, 404);
  await phone.post(`/p/consent/${token}`, { signature: signature(), signerName: 'Adult Patient' });
  assert.equal(db.get('SELECT status FROM consent_forms WHERE id = ?', f.id).status, 'pending', 'must confirm understanding');
  await phone.post(`/p/consent/${token}`, { signature: signature(), signerName: 'Adult Patient', understood: '1' });
  const signed = db.get('SELECT * FROM consent_forms WHERE id = ?', f.id);
  assert.equal(signed.status, 'signed_digital');
  assert.equal(signed.sign_method, 'digital_phone');
  assert.ok(db.get('SELECT 1 FROM documents WHERE id = ? AND shared = 1', signed.pdf_doc_id));
  assert.equal((await phone.get(`/p/consent/${token}`)).status, 404, 'link dies once signed');
  assert.throws(() => Consent.voidForm(clinic, f.id), /unsigned/);
  assert.throws(() => Consent.uploadScan(clinic, f.id, Buffer.from('%PDF-x'), desk.id), /closed/);

  const kid = Consent.createForm(clinic, child, uid, { template: 'extraction' });
  await assert.rejects(Consent.signDigitally(clinic, kid.id, { signature: signature(), signerName: 'Child', understood: '1' }, 'digital_tablet'), /guardian/);
  const up = await web.send('POST', `/app/consent/${kid.id}/scan`, { raw: Buffer.from('%PDF-1.4 signed'), headers: { 'x-requested-with': 'upload' } });
  assert.equal(up.status, 200);
  assert.equal(db.get('SELECT status FROM consent_forms WHERE id = ?', kid.id).status, 'signed_paper_uploaded');
  assert.equal(db.get('SELECT uploaded_by FROM consent_forms WHERE id = ?', kid.id).uploaded_by, desk.id);
  const sigPath = signed.signature_data_path;
  deleteRecord(clinic, 'consent', f.id, 'Wrong procedure recorded');
  assert.ok(!fs.existsSync(path.join(config.filesDir, sigPath)));
});

test('billing: totals, part payments, no overpayment, void rules and profit', () => {
  const { clinic, uid } = makeClinic();
  const p = makePatient(clinic, { name: 'Payer', phone: '9840000601' });
  const inv = Billing.createInvoice(clinic, p, { items: [{ description: 'Crown', qty: 2, unitPrice: 3000 }, { description: '', qty: 1, unitPrice: 5 }], discount: 500 }, uid);
  assert.equal(inv.total, 5500);
  assert.throws(() => Billing.createInvoice(clinic, p, { items: [{ description: 'X', unitPrice: 10 }], discount: 50 }, uid), /discount/);
  Billing.addPayment(clinic, inv.id, { amount: 2000, method: 'upi' }, uid);
  assert.throws(() => Billing.addPayment(clinic, inv.id, { amount: 4000, method: 'cash' }, uid), /1 to 3500/);
  assert.throws(() => Billing.voidInvoice(clinic, inv.id, 'wrong bill'), /no payments/);
  Billing.addPayment(clinic, inv.id, { amount: 3500, method: 'cash' }, uid);
  assert.equal(Billing.getInvoice(clinic.id, inv.id).status, 'paid');
  Billing.addExpense(clinic, { date: localDate(), category: 'Rent', amount: 1500 }, uid);
  const f = Billing.finance(clinic.id);
  assert.deepEqual([f.income, f.expenses, f.profit], [5500, 1500, 4000]);
  const other = makeClinic();
  assert.equal(Billing.getInvoice(other.clinic.id, inv.id), null, 'tenant scoped');
});

test('owners cannot take over admin accounts or verify their own dentist profile', async () => {
  const { clinic } = makeClinic();
  const owner = person(clinic, 'owner', { isDentist: false });
  const admin = person(clinic, 'admin');
  const web = await session(owner.email);
  await web.post(`/app/team/${admin.id}/password`, { password: 'hijacked-password' });
  assert.equal((await session(admin.email)).jar.has('sv_staff'), true, 'admin password unchanged');
  await web.post('/app/team', { name: 'Sneaky', email: 'sneaky@feature.test', role: 'admin', password: 'a-long-password' });
  assert.ok(!db.get("SELECT 1 FROM users WHERE email = 'sneaky@feature.test'"));
  await web.post(`/app/team/${owner.id}`, { op: 'save', is_dentist: '1', qualification: 'BDS' });
  assert.equal(db.get('SELECT is_dentist FROM memberships WHERE user_id = ?', owner.id).is_dentist, 0);
});

test('personal settings: every role changes its own password and other sessions end', async () => {
  const { clinic } = makeClinic();
  for (const role of ['admin', 'owner', 'dentist', 'front_desk', 'lab']) {
    const who = person(clinic, role);
    const here = await session(who.email), there = await session(who.email);
    assert.equal((await here.get('/app/my-settings')).status, 200, role);
    await here.post('/app/my-settings/password', { current: 'a-long-password', password: 'another-long-one', confirm: 'another-long-one' });
    assert.equal((await here.get('/app/my-settings')).status, 200);
    assert.equal((await there.get('/app/my-settings')).status, 302, 'other device signed out');
  }
});

test('Tamil screens follow the viewer, not the patient, and revert cleanly to English', async () => {
  const { clinic } = makeClinic();
  const desk = person(clinic, 'front_desk');
  const web = await session(desk.email);
  const stripToggle = (htmlText) => htmlText
    .replace(/<form method="post" action="\/lang"[\s\S]*?<\/form>/g, '')
    .replace(/<option value="ta"[^>]*>தமிழ்<\/option>/g, '');

  // Starts in English
  const enInit = await web.get('/app');
  assert.match(enInit.text_, /<html lang="en"/);
  assert.match(enInit.headers.get('cache-control') || '', /no-store/);
  assert.match(enInit.headers.get('vary') || '', /Cookie/i);
  assert.match(enInit.text_, /<script type="application\/json" id="sv-i18n">\{\}<\/script>/);

  // Switch to Tamil
  await web.post('/lang', { lang: 'ta', back: '/app' });
  const taToday = (await web.get('/app')).text_;
  assert.match(taToday, /<html lang="ta"/);
  assert.match(taToday, /இன்று/);
  assert.match(taToday, /draft awaiting native speaker review/);
  assert.match(taToday, /<script type="application\/json" id="sv-i18n">\{[^}]+\}<\/script>/);
  assert.match((await web.get('/app/queue')).text_, /வரிசை/);
  assert.match((await web.get('/nonexistent-page-404')).text_, /பக்கம் கிடைக்கவில்லை/);

  // Switch back to English (and verify open-redirect guard)
  const off = await web.post('/lang', { lang: 'en', back: '//evil.example' });
  assert.doesNotMatch(off.headers.get('location'), /evil/);
  for (const url of ['/app', '/app/queue', '/app/my-settings', '/nonexistent-page-404']) {
    const res = await web.get(url);
    assert.match(res.text_, /<html lang="en"/, `${url} should revert to lang="en"`);
    assert.match(res.text_, /<script type="application\/json" id="sv-i18n">\{\}<\/script>/, `${url} should clear client i18n`);
    assert.doesNotMatch(stripToggle(res.text_), /[\u0B80-\u0BFF]/, `${url} should have no leftover Tamil text`);
  }

  // Patient Portal EN -> TA -> EN
  const pt = makePatient(clinic, { name: 'Meena', phone: '9840000777', lang: 'ta' });
  const pweb = await session(null, ptBase);
  const code = (await pweb.post('/p/login', { phone: pt.phone })).text_;
  const otp = db.get('SELECT code_hash FROM patient_otps WHERE phone = ?', pt.phone);
  assert.ok(otp);
  await pweb.post('/lang', { lang: 'ta', back: '/' });
  const ptGreetTa = (await pweb.get('/')).text_;
  assert.match(ptGreetTa, /<html lang="ta"/);
  assert.match(ptGreetTa, /நோயாளி தளம்/);
  await pweb.post('/lang', { lang: 'en', back: '/' });
  const ptGreetEn = (await pweb.get('/')).text_;
  assert.match(ptGreetEn, /<html lang="en"/);
  assert.doesNotMatch(stripToggle(ptGreetEn), /[\u0B80-\u0BFF]/, 'Patient portal should have no leftover Tamil text');
});

test('owner summaries go out once', async () => {
  const { clinic } = makeClinic();
  const owner = person(clinic, 'owner');
  db.run('UPDATE users SET phone = ?, prefs_json = ? WHERE id = ?', '+919840000999', JSON.stringify({ monthlyEmail: true, dailyWhatsApp: true }), owner.id);
  const first = `${addMonthsDate(`${localDate().slice(0, 7)}-01`, 1)}`;
  const mails = mailLog.length;
  await tick(localToIso(first, '10:00'));
  await tick(localToIso(first, '10:01'));
  assert.equal(mailLog.length, mails + 1);
  assert.equal(sentLog.filter((m) => m.to === '+919840000999').length, 1);
});

test('cancelling a sitting visit clears its date, so no reminder or false no-show follows', async () => {
  const { clinic } = makeClinic();
  const p = makePatient(clinic, { name: 'Cancel Case', phone: '9840000701' });
  const tid = D.createTreatment(clinic, p, { name: 'Crown', totalSittings: 2 });
  const s = db.get('SELECT id FROM sittings WHERE treatment_id = ? AND seq = 1', tid);
  const date = futureWeekday(4);
  D.scheduleSitting(clinic, s.id, localToIso(date, '11:00'));
  D.cancelAppointment(clinic, db.get('SELECT id FROM appointments WHERE sitting_id = ?', s.id).id);
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', s.id).status, 'unscheduled');
  await tick(addDays(localToIso(date, '12:00'), -1));
  await tick(addDays(localToIso(date, '12:00'), 1));
  assert.equal(db.get('SELECT COUNT(*) AS n FROM messages WHERE patient_id = ?', p.id).n, 0);
  assert.equal(D.noShowCount(clinic.id, p.id), 0);
  assert.equal((await D.handleInbound('9840000701', 'ok thanks')).reason, 'acknowledgement');
  assert.equal(D.openTasks(clinic.id).length, 0);
});
