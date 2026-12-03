import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, D, futureWeekday } from './helpers.js';
import { createApp } from '../src/app.js';
import { createPatientApp } from '../patient-portal/app.js';
import { sentLog } from '../src/lib/whatsapp/console.js';
import { resetRateLimits } from '../src/lib/auth.js';

let server, base, ptServer, ptBase;
before(async () => {
  const app = createApp();
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  await new Promise((r) => { ptServer = createPatientApp().listen(0, r); });
  ptBase = `http://127.0.0.1:${ptServer.address().port}`;
});
after(() => { server.close(); ptServer.close(); });

/** Tiny browser: keeps cookies, never follows redirects automatically. */
function browser(origin = base) {
  const jar = new Map();
  const send = async (method, path, { form, json, raw, headers = {} } = {}) => {
    const h = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    if (json) { body = JSON.stringify(json); h['content-type'] = 'application/json'; }
    if (raw) body = raw;
    const res = await fetch(origin + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(k); else jar.set(k, v);
    }
    res.text_ = await res.text();
    return res;
  };
  return { get: (p, o) => send('GET', p, o), post: (p, form, o = {}) => send('POST', p, { form, ...o }), jar, send };
}
const loc = (res) => res.headers.get('location');
const ok = (res, what) => assert.equal(res.status, 200, `${what}: expected 200, got ${res.status} ${res.text_.slice(0, 200)}`);

let staff, clinic, patientId;

const ONBOARD = {
  clinic: 'Asha Dental', city: 'Chennai', phone: '9840011111', address: '5 Main Rd', lang: 'en', accent: 'teal', plan: 'retain',
  admin_name: 'Setup Admin', admin_email: 'admin@clinic.test', admin_password: 'a-long-password',
  owner_name: 'Dr Asha', owner_email: 'asha@clinic.test', owner_password: 'a-long-password', owner_is_dentist: '1', owner_qualification: 'BDS', owner_reg: 'TN-1',
  staff_role: 'front_desk', staff_name: 'Desk Person', staff_email: 'desk@clinic.test', staff_password: 'a-long-password', staff_qualification: '', staff_reg: '',
  open1: '09:30', close1: '18:00', open2: '09:30', close2: '18:00', open3: '09:30', close3: '18:00', open4: '09:30', close4: '18:00', open5: '09:30', close5: '18:00', open6: '09:30', close6: '14:00',
  slot: '30', reminderDays: '2', postop: '24', feeRecall: '800', terms: '1'
};
let admin;
const signIn = async (email, password = 'a-long-password') => { resetRateLimits(); const b = browser(); await b.post('/login', { email, password }); assert.ok(b.jar.has('sv_staff'), `sign in ${email}`); return b; };

test('a fresh install greets, onboards once, then locks', async () => {
  const anon = browser();
  assert.match((await anon.get('/')).text_, /Start Clinic Setup/);
  ok(await anon.get('/onboarding'), 'wizard');
  const bad = await anon.post('/onboarding', { ...ONBOARD, owner_qualification: '' });
  assert.equal(bad.status, 302);
  assert.equal(db.get('SELECT COUNT(*) AS n FROM clinics').n, 0, 'nothing half-created');
  admin = browser();
  const res = await admin.post('/onboarding', ONBOARD);
  assert.equal(loc(res), '/app/setup', res.text_.slice(0, 200));
  clinic = db.get("SELECT * FROM clinics WHERE slug = 'asha-dental'");
  assert.equal(clinic.plan, 'retain');
  assert.deepEqual(db.all('SELECT role FROM memberships ORDER BY role').map((m) => m.role), ['admin', 'front_desk', 'owner']);
  assert.equal((await browser().get('/onboarding')).status, 403, 'locked');
  assert.equal((await browser().post('/onboarding', ONBOARD)).status, 403, 'locked for posts');
  const greet = await browser().get('/');
  assert.match(greet.text_, /Asha Dental/);
  assert.doesNotMatch(greet.text_, /₹/, 'no marketing or prices on the front door');
  assert.equal((await browser().get('/signup')).status, 404);
  staff = await signIn('asha@clinic.test'); // owner who is also a dentist
});

test('unauthenticated visitors are sent to sign in; wrong password is refused', async () => {
  const anon = browser();
  const r = await anon.get('/app/patients');
  assert.equal(r.status, 302);
  assert.match(loc(r), /^\/login/);
  resetRateLimits();
  const bad = await anon.post('/login', { email: 'asha@clinic.test', password: 'nope-nope-nope' });
  assert.equal(bad.status, 302);
  assert.equal(loc(bad), '/login');
  assert.ok(!anon.jar.has('sv_staff'));
});

test('cross-site form posts are blocked', async () => {
  const r = await staff.post('/app/patients', { name: 'X', phone: '9840099999' }, { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } });
  assert.equal(r.status, 403);
});

test('security headers are set', async () => {
  const r = await staff.get('/login');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

test('staff can add a patient, start a treatment and schedule a sitting', async () => {
  let r = await staff.post('/app/patients', { name: 'Meera Krishnan', phone: '98400 12345', lang: 'en', optIn: '1' });
  assert.equal(r.status, 302);
  patientId = loc(r).split('/').pop();
  r = await staff.post(`/app/patients/${patientId}/treatments`, { name: 'Root canal', totalSittings: '3', feePerSitting: '3500' });
  assert.equal(r.status, 302);
  assert.match(loc(r), /[?&]sitting=/);
  const sittingId = loc(r).split('sitting=')[1];
  const date = futureWeekday(4);
  const slots = await staff.get(`/app/api/slots?date=${date}`);
  ok(slots, 'slots');
  const time = JSON.parse(slots.text_).slots[2].time;
  r = await staff.post(`/app/sittings/${sittingId}/schedule`, { date, time });
  assert.equal(r.status, 302);
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', sittingId).status, 'scheduled');
});

test('every staff page renders (and plan-gated pages are gated)', async () => {
  for (const p of ['/app', '/app?view=chair', '/app/queue', '/app/queue?view=list', '/app/calls', '/app/appointments', '/app/patients', `/app/patients/${patientId}`, '/app/treatments', '/app/lab', '/app/recalls', '/app/reports', '/app/messages', '/app/billing', '/app/finance', '/app/content', '/app/team', '/app/settings', '/app/settings?tab=plan', '/app/settings?tab=activity', '/app/my-settings', '/app/reports.csv'])
    ok(await staff.get(p), p);
  for (const tab of ['overview', 'treatments', 'records', 'rx', 'teeth', 'lab', 'consent', 'billing', 'timeline']) ok(await staff.get(`/app/patients/${patientId}?tab=${tab}`), tab);
  for (const p of ['/app/setup', '/app/setup/branding', '/app/setup/templates', '/app/setup/import', '/app/setup/compliance', '/app/setup/plan', '/app/setup/deletions', '/app/locations']) {
    ok(await admin.get(p), p);
    if (p.startsWith('/app/setup')) assert.equal((await staff.get(p)).status, 403, `owner cannot open ${p}`);
  }
  assert.equal((await admin.get('/app/setup/website')).status, 402, 'website needs Discover');
  db.run('UPDATE clinics SET discover = 1 WHERE id = ?', clinic.id);
  ok(await admin.get('/app/setup/website'), 'website');
  const plan = (await staff.get('/app/settings?tab=plan')).text_;
  assert.match(plan, /₹5,499/); assert.match(plan, /₹6,489/);
});

test('website publishing is blocked until the compliance checklist passes', async () => {
  const form = (about) => ({ about, name: 'Check-up', fee_min: '500', fee_max: '1500', maps: '', published: '1' });
  let r = await admin.post('/app/setup/website', form('The best dentist in Chennai with 100% satisfied patients.'));
  assert.equal(r.status, 302);
  assert.equal(db.get('SELECT published FROM sites WHERE clinic_id = ?', clinic.id).published, 0);
  r = await admin.post('/app/setup/website', form('A general dental clinic in Mylapore. Appointments only.'));
  assert.equal(db.get('SELECT published FROM sites WHERE clinic_id = ?', clinic.id).published, 1);
  const site = await browser().get('/c/asha-dental');
  ok(site, 'public site');
  assert.match(site.text_, /TN-1/);
  assert.doesNotMatch(site.text_, /testimonial/i);
});

test('education articles need a dentist approval and pass the linter', async () => {
  let r = await staff.post('/app/content', { key: 'brushing' });
  const aid = loc(r).split('/').pop();
  assert.equal((await browser().get(`/c/asha-dental/learn/brushing`)).status, 404, 'draft is not public');
  r = await staff.post(`/app/content/${aid}/approve`, { ok: 'on' });
  assert.equal(r.status, 302);
  const article = await browser().get('/c/asha-dental/learn/brushing');
  ok(article, 'approved article');
  assert.match(article.text_, /<h2>The basics<\/h2><p>Brush twice a day/);
  assert.doesNotMatch(article.text_, /<h2>The basics\s+Brush twice/);
  // Editing a live article takes it offline again.
  await staff.post(`/app/content/${aid}`, { title: 'How to brush', body: 'We are the best in town.' });
  assert.equal((await browser().get('/c/asha-dental/learn/brushing')).status, 404);
  r = await staff.post(`/app/content/${aid}/approve`, { ok: 'on' });
  assert.equal(db.get('SELECT status FROM articles WHERE id = ?', aid).status, 'draft', 'advertising language blocks approval');
});

test('public landing, legal, booking pages render; online booking creates a patient and appointment', async () => {
  const pub = browser();
  for (const p of ['/', '/privacy', '/terms', '/healthz', '/login']) ok(await pub.get(p), p);
  assert.equal((await pub.get('/p/login')).status, 404, 'clinic app no longer serves patient login');
  ok(await browser(ptBase).get('/p/login'), '/p/login on patient portal');
  const date = futureWeekday(6);
  const page = await pub.get(`/c/asha-dental/book?date=${date}`);
  ok(page, 'booking page');
  const time = /name="time" value="([^"]+)"/.exec(page.text_)[1];
  const r = await pub.post('/c/asha-dental/book', { date, time, name: 'Walk Up', phone: '9840077777', lang: 'en', records: '1', optin: '1' });
  assert.equal(r.status, 302);
  assert.match(loc(r), /booked/);
  const booked = await pub.get(loc(r));
  ok(booked, 'booked confirmation');
  assert.match(booked.text_, /http:\/\/localhost:3001\/p/);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM appointments WHERE source = 'web' AND clinic_id = ?", clinic.id).n, 1);
  assert.match(sentLog.at(-1).body, /appointment at Asha Dental is booked/);
  const bot = await pub.post('/c/asha-dental/book', { date, time, name: 'Bot', phone: '9840077778', website: 'spam', records: '1' });
  assert.equal(db.get("SELECT COUNT(*) AS n FROM patients WHERE name = 'Bot'").n, 0, 'honeypot');
});

test('tenant isolation: another clinic cannot open this clinic\'s patient', async () => {
  const { createClinic, createUser } = await import('../src/bootstrap.js');
  const uid = createUser({ name: 'Dr Other', email: 'other@clinic.test', password: 'a-long-password' });
  createClinic({ name: 'Other Dental', city: 'Pune', ownerUserId: uid, ownerIsDentist: true, plan: 'retain' });
  const other = await signIn('other@clinic.test');
  assert.equal((await other.get(`/app/patients/${patientId}`)).status, 404);
  const sit = db.get('SELECT id FROM sittings WHERE patient_id = ? LIMIT 1', patientId).id;
  await other.post(`/app/sittings/${sit}/done`, {});
  assert.notEqual(db.get('SELECT status FROM sittings WHERE id = ?', sit).status, 'done', 'cannot change another clinic\'s sitting');
  assert.doesNotMatch((await other.get('/app/patients')).text_, /Meera/);
});

test('front desk role cannot reach owner-only pages', async () => {
  const desk = await signIn('desk@clinic.test');
  ok(await desk.get('/app/patients'), 'desk patients');
  assert.equal((await desk.get('/app/settings')).status, 403);
  assert.equal((await desk.get('/app/team')).status, 403);
  assert.match((await desk.get('/app/settings')).text_, /ask the owner of Asha Dental/);
  assert.match((await desk.get('/app/reports')).text_, /owner and dentists/);
  assert.equal((await desk.get('/app/finance')).status, 403);
  const record = (await desk.get(`/app/patients/${patientId}?tab=records`)).text_;
  assert.match(record, /Records are added by the clinic/);
  assert.doesNotMatch(record, /Write a prescription/, 'no write form for reception');
  await desk.post(`/app/patients/${patientId}/documents`, { kind: 'note', title: 'x', body: 'y' });
  assert.equal(db.get('SELECT COUNT(*) AS n FROM documents').n, 0);
});

test('WhatsApp webhook needs the secret and routes a reply', async () => {
  const hook = (secret, body) => fetch(`${base}/webhooks/whatsapp${secret ? `?secret=${secret}` : ''}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await hook(null, { from: '919840012345', text: '1' })).status, 401);
  const { tick } = await import('../src/scheduler.js');
  const { addDays } = await import('../src/lib/dates.js');
  const s = db.get("SELECT * FROM sittings WHERE patient_id = ? AND status = 'scheduled'", patientId);
  await tick(addDays(s.scheduled_at, -1));
  const res = await hook('dev-webhook-secret', { entry: [{ changes: [{ value: { messages: [{ from: '919840012345', text: { body: '2' } }] } }] }] });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.results[0].action, 'reschedule_requested');
  assert.equal(D.openTasks(clinic.id)[0].kind, 'reschedule');
});

test('patient app: OTP sign-in, pages, consent, export and deletion request', async () => {
  resetRateLimits();
  const pt = browser(ptBase);
  let r = await pt.post('/p/login', { phone: '98400 12345' });
  assert.equal(r.status, 302);
  const code = /your code is (\d{6})/.exec(decodeURIComponent(pt.jar.get('sv_flash')))[1];
  r = await pt.post('/p/verify', { phone: '+919840012345', code: '000000' });
  assert.equal(r.status, 302, 'wrong code is refused with a redirect back');
  assert.ok(!pt.jar.has('sv_patient'));
  r = await pt.post('/p/verify', { phone: '+919840012345', code });
  assert.equal(loc(r), '/p');
  for (const p of ['/p', '/p/teeth', '/p/appointments', '/p/records', '/p/privacy', '/p/export.json', '/p/offline']) ok(await pt.get(p), p);
  assert.equal((await pt.get('/manifest.webmanifest')).status, 200);
  for (const blocked of ['/app', '/onboarding', '/login', '/c/asha-dental']) assert.equal((await pt.get(blocked)).status, 404, `patient portal blocks ${blocked}`);
  const ptPrivacy = await pt.get('/privacy');
  ok(ptPrivacy, 'patient portal privacy');
  assert.match(ptPrivacy.text_, /Patient sign in/);
  assert.doesNotMatch(ptPrivacy.text_, /Staff sign in/);
  await pt.post('/lang', { lang: 'ta', back: '/p/teeth' });
  const taTeeth = await pt.get('/p/teeth');
  ok(taTeeth, 'tamil patient teeth');
  assert.match(taTeeth.text_, /என் பற்கள்/);
  await pt.post('/lang', { lang: 'en', back: '/p/teeth' });
  await pt.post('/p/consent', { who: patientId, on: '0' });
  assert.equal(db.get('SELECT opt_in FROM patients WHERE id = ?', patientId).opt_in, 0);
  await pt.post('/p/erasure', { who: patientId });
  assert.equal(D.openTasks(clinic.id).some((t) => t.kind === 'erasure_request'), true);
  // An unregistered number gets the same response and no session.
  const stranger = browser(ptBase);
  r = await stranger.post('/p/login', { phone: '9999999999' });
  assert.match(loc(r), /verify/);
});

test('documents: upload sniffing, signed links and expiry', async () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n');
  let r = await staff.send('POST', `/app/patients/${patientId}/documents/upload`, { raw: pdf, headers: { 'content-type': 'application/pdf', 'x-title': 'OPG', 'x-kind': 'xray' } });
  assert.equal(r.status, 200);
  const doc = db.get('SELECT * FROM documents WHERE patient_id = ? AND path IS NOT NULL', patientId);
  assert.equal(doc.mime, 'application/pdf');
  r = await staff.send('POST', `/app/patients/${patientId}/documents/upload`, { raw: Buffer.from('<script>alert(1)</script>'), headers: { 'content-type': 'text/html', 'x-title': 'x' } });
  assert.equal(r.status, 302, 'non-image/PDF content is refused');
  const { signFileLink } = await import('../src/lib/auth.js');
  const link = signFileLink(doc.id, 5);
  const file = await browser().get(link);
  ok(file, 'signed file');
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.equal((await browser().get(link.replace(/sig=.{4}/, 'sig=AAAA'))).status, 404, 'tampered signature');
  assert.equal((await browser().get(`/files/${doc.id}`)).status, 404, 'unsigned link');
});

test('import is admin only: lapsed patients land on Call today; bad rows are reported', async () => {
  const csv = 'name,phone,language,last_visit,whatsapp_consent\nOld Patient,9840088881,en,2025-01-10,yes\nBad Phone,123,en,,no\nNew Patient,9840088882,hi,,no';
  assert.equal((await staff.post('/app/setup/import', { csv, confirm: 'on' })).status, 403);
  assert.equal((await admin.post('/app/setup/import', { csv, confirm: 'on' })).status, 302);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM patients WHERE phone IN ('+919840088881','+919840088882')").n, 2);
  assert.ok(D.openTasks(clinic.id).some((t) => t.kind === 'lapsed_recall' && t.patient_name === 'Old Patient'));
});

test('only the admin deletes, with a reason; dentists correct instead', async () => {
  await staff.post(`/app/patients/${patientId}/documents`, { kind: 'prescription', title: 'Rx', body: 'Original text', shared: '1' });
  const d = db.get("SELECT * FROM documents WHERE title = 'Rx'");
  await staff.post(`/app/documents/${d.id}/addendum`, { body: 'Corrected dose' });
  assert.equal(db.get('SELECT body FROM documents WHERE id = ?', d.id).body, 'Original text');
  assert.equal(db.get('SELECT COUNT(*) AS n FROM documents WHERE addendum_of = ?', d.id).n, 1);
  const appt = db.get('SELECT id FROM appointments WHERE patient_id = ? LIMIT 1', patientId);
  const desk = await signIn('desk@clinic.test');
  for (const who of [staff, desk]) {
    assert.equal((await who.post(`/app/delete/document/${d.id}`, { reason: 'trying anyway' })).status, 403);
    assert.equal((await who.post(`/app/delete/appointment/${appt.id}`, { reason: 'trying anyway' })).status, 403);
    assert.equal((await who.post(`/app/patients/${patientId}/erase`, { reason: 'trying anyway', confirmName: 'Meera Krishnan' })).status, 403);
  }
  assert.doesNotMatch((await staff.get(`/app/patients/${patientId}?tab=records`)).text_, /Delete permanently/);
  assert.match((await admin.get(`/app/patients/${patientId}?tab=records`)).text_, /Delete permanently/);
  await admin.post(`/app/delete/document/${d.id}`, { reason: '' });
  assert.ok(db.get('SELECT 1 FROM documents WHERE id = ?', d.id), 'a reason is required');
  await admin.post(`/app/delete/document/${d.id}`, { reason: 'Duplicate test entry' });
  assert.ok(!db.get('SELECT 1 FROM documents WHERE id = ?', d.id));
  assert.match(db.get("SELECT meta FROM audit_log WHERE action = 'record.delete'").meta, /Duplicate test entry/);
  await admin.post(`/app/patients/${patientId}/documents`, { kind: 'note', title: 'Admin note', body: 'no' });
  assert.ok(!db.get("SELECT 1 FROM documents WHERE title = 'Admin note'"), 'admin cannot write clinical records');
});

test('erasure: patient request needs owner approval, then the admin erases', async () => {
  const body = { reason: 'Patient request', confirmName: 'Meera Krishnan' };
  await admin.post(`/app/patients/${patientId}/erase`, body);
  assert.equal(db.get('SELECT deleted_at FROM patients WHERE id = ?', patientId).deleted_at, null, 'blocked until approved');
  const task = db.get("SELECT id FROM tasks WHERE kind = 'erasure_request' AND resolved_at IS NULL");
  assert.equal((await admin.post(`/app/erasure/${task.id}/approve`, {})).status, 403, 'only the owner approves');
  await staff.post(`/app/erasure/${task.id}/approve`, {});
  assert.equal((await admin.post(`/app/patients/${patientId}/erase`, body)).status, 302);
  const p = db.get('SELECT * FROM patients WHERE id = ?', patientId);
  assert.equal(p.name, 'Erased patient');
  assert.equal(db.get('SELECT COUNT(*) AS n FROM documents WHERE patient_id = ?', patientId).n, 0);
  assert.ok(db.get("SELECT 1 FROM audit_log WHERE action = 'patient.erase'"));
  assert.equal((await staff.get(`/app/patients/${patientId}`)).status, 404);
});

test('redesigned navigation: no More dump, contextual subnav, and full-width non-queue pages', async () => {
  const today = await staff.get('/app');
  assert.equal(today.status, 200);
  assert.doesNotMatch(today.text_, /class="d-more/, 'no More dropdown clutter');
  assert.match(today.text_, /d-shell--wide/, 'queue is a drawer, never a column squeezing Today');
  assert.match(today.text_, /data-rail-toggle/, 'queue drawer can be opened from the header');
  assert.match(today.text_, /more-insights/, 'analytics are tucked into an expandable section');

  const billing = await staff.get('/app/billing');
  assert.equal(billing.status, 200);
  assert.match(billing.text_, /d-shell--wide/, 'Billing uses full-width workspace');
  assert.match(billing.text_, /aria-label="Section navigation"/, 'Billing has contextual sub-navigation');

  const settings = await staff.get('/app/settings');
  assert.equal(settings.status, 200);
  assert.match(settings.text_, /d-shell--wide/);
  assert.match(settings.text_, /\/app\/team/);

  const setup = await admin.get('/app/setup');
  assert.equal(setup.status, 200);
  assert.match(setup.text_, /\/app\/setup\/branding/);
  assert.match(setup.text_, /\/app\/setup\/deletions/);
});

test('QA audit regression checks: booking links, rx filter, accessibility labels, queue empty state, and SW rules', async () => {
  // Re-verify patient portal links, free-text Rx classification, and correction download
  const { createClinic, createUser } = await import('../src/bootstrap.js');
  const uid = createUser({ name: 'Dr QA', email: 'qa@clinic.test', password: 'a-long-password' });
  const qa = createClinic({ name: 'QA Dental', city: 'Chennai', ownerUserId: uid, ownerIsDentist: true, plan: 'retain' });
  const qaClinic = D.getClinic(qa.clinicId);
  const qaPatient = D.createPatient(qaClinic, { name: 'QA Patient', phone: '9840066666', lang: 'en', optIn: true });
  const qaStaff = await signIn('qa@clinic.test');
  await qaStaff.post(`/app/patients/${qaPatient.id}/documents`, { kind: 'prescription', title: 'Post-RCT Rx', body: 'Amoxicillin 500mg', shared: '1' });
  const doc = db.get("SELECT * FROM documents WHERE clinic_id = ? AND title = 'Post-RCT Rx'", qaClinic.id);
  await qaStaff.post(`/app/documents/${doc.id}/addendum`, { body: 'Take after meals' });

  // Paid invoice to verify "1 Bill" singular and "Due balance ₹0" copy
  const B = await import('../src/services/billing.js');
  const inv = B.createInvoice(qaClinic, qaPatient, { items: [{ description: 'Checkup', unitPrice: 500 }] }, uid);
  B.addPayment(qaClinic, inv.id, { amount: 500, method: 'upi' }, uid);

  resetRateLimits();
  const pt = browser(ptBase);
  await pt.post('/p/login', { phone: '9840066666' });
  const code = /your code is (\d{6})/.exec(decodeURIComponent(pt.jar.get('sv_flash')))[1];
  await pt.post('/p/verify', { phone: '+919840066666', code });

  const ptEntry = await browser(ptBase).get('/');
  assert.match(ptEntry.text_, /data-greet-sub="Your dental care portal"/);
  assert.match(ptEntry.text_, /<meta name="description"/);

  const ptHome = await pt.get('/p');
  ok(ptHome, 'qa patient home');
  assert.doesNotMatch(ptHome.text_, /href="\/c\/qa-dental\/book"/, 'no relative /c/ booking link in patient portal');
  assert.match(ptHome.text_, /href="http:\/\/localhost:3000\/c\/qa-dental\/book"/);
  assert.match(ptHome.text_, /1 Rx · 0 Reports · 1 Bill</);
  assert.match(ptHome.text_, /<small>Due balance<\/small><strong>₹0<\/strong>/);

  const ptRecords = await pt.get('/p/records');
  ok(ptRecords, 'qa patient records');
  assert.match(ptRecords.text_, /data-pt-item="rx"[\s\S]*Post-RCT Rx/);
  assert.match(ptRecords.text_, new RegExp(`/p/documents/${doc.id}/pdf`));

  const ptAppts = await pt.get('/p/appointments');
  assert.doesNotMatch(ptAppts.text_, /href="\/c\/qa-dental\/book"/);
  const ptPrivacy = await pt.get('/p/privacy');
  assert.doesNotMatch(ptPrivacy.text_, /href="\/c\/qa-dental\/book"/);

  // Accessibility labels & queue empty state
  const patientsPage = await qaStaff.get('/app/patients');
  assert.match(patientsPage.text_, /<label class="sr-only" for="q"/);
  assert.match(patientsPage.text_, /id="rail-search-queue"/);
  assert.match(patientsPage.text_, /<meta name="description"/);
  const queuePage = await qaStaff.get('/app/queue');
  assert.match(queuePage.text_, /No patients waiting/);

  // Service worker excludes /p/prescriptions from caching
  const sw = await browser(ptBase).get('/sw.js');
  ok(sw, 'sw.js');
  assert.match(sw.text_, /prescriptions/);
});

test('equipment tracker: receptionist manages, flags issues, owner sees alerts, only admin deletes', async () => {
  const desk = await signIn('desk@clinic.test');
  const owner = await signIn('asha@clinic.test');
  const adm = await signIn('admin@clinic.test');

  ok(await desk.get('/app/equipment'), 'equipment page renders');

  await desk.post('/app/equipment', {
    name: 'Autoclave Class B',
    category: 'sterilization',
    location: 'Sterilization Room',
    status: 'working',
    last_serviced_on: '2026-10-01',
    next_service_due: '2027-01-15',
    vendor_name: 'SterilCare',
    vendor_phone: '+919840033220',
    note: 'Monthly spore test'
  });
  const eq = db.get('SELECT * FROM equipment WHERE clinic_id = ? AND name = ?', clinic.id, 'Autoclave Class B');
  assert.ok(eq);
  assert.equal(eq.status, 'working');

  await owner.post(`/app/equipment/${eq.id}/flag`, { status: 'out_of_order', note: 'Door gasket leaking' });
  const flagged = db.get('SELECT * FROM equipment WHERE id = ?', eq.id);
  assert.equal(flagged.status, 'out_of_order');
  assert.equal(flagged.note, 'Door gasket leaking');
  const ownerHome = (await owner.get('/app')).text_;
  assert.match(ownerHome, /Open Equipment/);

  assert.equal((await desk.post(`/app/equipment/${eq.id}/delete`, {})).status, 403);
  await desk.post(`/app/equipment/${eq.id}/service`, {});
  const fixed = db.get('SELECT * FROM equipment WHERE id = ?', eq.id);
  assert.equal(fixed.status, 'working');
  assert.equal(fixed.note, null);

  await adm.post(`/app/equipment/${eq.id}/delete`, {});
  assert.equal(db.get('SELECT * FROM equipment WHERE id = ?', eq.id), undefined);
});
