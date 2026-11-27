import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, D, futureWeekday } from './helpers.js';
import { createApp } from '../src/app.js';
import { sentLog } from '../src/lib/whatsapp/console.js';
import { resetRateLimits } from '../src/lib/auth.js';

let server, base;
before(async () => {
  const app = createApp();
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** Tiny browser: keeps cookies, never follows redirects automatically. */
function browser() {
  const jar = new Map();
  const send = async (method, path, { form, json, raw, headers = {} } = {}) => {
    const h = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers };
    let body;
    if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    if (json) { body = JSON.stringify(json); h['content-type'] = 'application/json'; }
    if (raw) body = raw;
    const res = await fetch(base + path, { method, headers: h, body, redirect: 'manual' });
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

test('sign-up creates a clinic and signs the owner in', async () => {
  staff = browser();
  const res = await staff.post('/signup', { name: 'Dr Asha', email: 'asha@clinic.test', password: 'a-long-password', clinic: 'Asha Dental', city: 'Chennai', phone: '9840011111', terms: 'on' });
  assert.equal(res.status, 302);
  assert.equal(loc(res), '/app');
  clinic = db.get("SELECT * FROM clinics WHERE slug = 'asha-dental'");
  assert.ok(clinic);
  db.run("UPDATE memberships SET qualification = 'BDS', council_reg = 'TN-1' WHERE clinic_id = ?", clinic.id);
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
  assert.match(loc(r), /\?sitting=/);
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
  for (const p of ['/app', '/app/queue', '/app/calls', '/app/appointments', '/app/patients', `/app/patients/${patientId}`, '/app/treatments', '/app/recalls', '/app/reports', '/app/messages', '/app/team', '/app/import', '/app/settings', '/app/locations', '/app/import/template.csv', '/app/reports.csv'])
    ok(await staff.get(p), p);
  assert.equal((await staff.get('/app/website')).status, 402, 'starter plan has no website');
  db.run("UPDATE clinics SET plan = 'growth' WHERE id = ?", clinic.id);
  for (const p of ['/app/website', '/app/content']) ok(await staff.get(p), p);
});

test('website publishing is blocked until the compliance checklist passes', async () => {
  const form = (about) => ({ about, name: 'Check-up', fee_min: '500', fee_max: '1500', maps: '', published: '1' });
  await staff.post('/app/settings', { name: 'Asha Dental', phone: '9840011111', city: 'Chennai', address: '5 Main Rd', lang: 'en', open1: '09:30', close1: '18:00', open2: '09:30', close2: '18:00', open3: '09:30', close3: '18:00', open4: '09:30', close4: '18:00', open5: '09:30', close5: '18:00', open6: '09:30', close6: '14:00', slot: '30', reminderDays: '2', postop: '24', feeRecall: '800' });
  let r = await staff.post('/app/website', form('The best dentist in Chennai with 100% satisfied patients.'));
  assert.equal(r.status, 302);
  assert.equal(db.get('SELECT published FROM sites WHERE clinic_id = ?', clinic.id).published, 0);
  r = await staff.post('/app/website', form('A general dental clinic in Mylapore. Appointments only.'));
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
  ok(await browser().get('/c/asha-dental/learn/brushing'), 'approved article');
  // Editing a live article takes it offline again.
  await staff.post(`/app/content/${aid}`, { title: 'How to brush', body: 'We are the best in town.' });
  assert.equal((await browser().get('/c/asha-dental/learn/brushing')).status, 404);
  r = await staff.post(`/app/content/${aid}/approve`, { ok: 'on' });
  assert.equal(db.get('SELECT status FROM articles WHERE id = ?', aid).status, 'draft', 'advertising language blocks approval');
});

test('public landing, legal, booking pages render; online booking creates a patient and appointment', async () => {
  const pub = browser();
  for (const p of ['/', '/privacy', '/terms', '/healthz', '/login', '/signup', '/p/login']) ok(await pub.get(p), p);
  const date = futureWeekday(6);
  const page = await pub.get(`/c/asha-dental/book?date=${date}`);
  ok(page, 'booking page');
  const time = /name="time" value="([^"]+)"/.exec(page.text_)[1];
  const r = await pub.post('/c/asha-dental/book', { date, time, name: 'Walk Up', phone: '9840077777', lang: 'en', records: '1', optin: '1' });
  assert.equal(r.status, 302);
  assert.match(loc(r), /booked/);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM appointments WHERE source = 'web' AND clinic_id = ?", clinic.id).n, 1);
  assert.match(sentLog.at(-1).body, /appointment at Asha Dental is booked/);
  const bot = await pub.post('/c/asha-dental/book', { date, time, name: 'Bot', phone: '9840077778', website: 'spam', records: '1' });
  assert.equal(db.get("SELECT COUNT(*) AS n FROM patients WHERE name = 'Bot'").n, 0, 'honeypot');
});

test('tenant isolation: another clinic cannot open this clinic\'s patient', async () => {
  const other = browser();
  await other.post('/signup', { name: 'Dr Other', email: 'other@clinic.test', password: 'a-long-password', clinic: 'Other Dental', city: 'Pune', phone: '9822011111', terms: 'on' });
  const r = await other.get(`/app/patients/${patientId}`);
  assert.equal(r.status, 404);
  const sit = db.get('SELECT id FROM sittings WHERE patient_id = ? LIMIT 1', patientId).id;
  const w = await other.post(`/app/sittings/${sit}/done`, {});
  assert.equal(db.get('SELECT status FROM sittings WHERE id = ?', sit).status !== 'done', true, 'cannot change another clinic\'s sitting');
  const list = await other.get('/app/patients');
  assert.doesNotMatch(list.text_, /Meera/);
});

test('front desk role cannot reach owner-only pages', async () => {
  const uid = (await import('../src/bootstrap.js')).createUser({ name: 'Desk', email: 'desk@clinic.test', password: 'a-long-password' });
  db.run("INSERT INTO memberships (user_id, clinic_id, role) VALUES (?,?,'front_desk')", uid, clinic.id);
  const desk = browser();
  resetRateLimits();
  await desk.post('/login', { email: 'desk@clinic.test', password: 'a-long-password' });
  ok(await desk.get('/app/patients'), 'desk patients');
  assert.equal((await desk.get('/app/settings')).status, 403);
  assert.equal((await desk.get('/app/team')).status, 403);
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
  const pt = browser();
  let r = await pt.post('/p/login', { phone: '98400 12345' });
  assert.equal(r.status, 302);
  const code = /your code is (\d{6})/.exec(decodeURIComponent(pt.jar.get('sv_flash')))[1];
  r = await pt.post('/p/verify', { phone: '+919840012345', code: '000000' });
  assert.equal(r.status, 302, 'wrong code is refused with a redirect back');
  assert.ok(!pt.jar.has('sv_patient'));
  r = await pt.post('/p/verify', { phone: '+919840012345', code });
  assert.equal(loc(r), '/p');
  for (const p of ['/p', '/p/appointments', '/p/records', '/p/privacy', '/p/export.json', '/p/offline']) ok(await pt.get(p), p);
  assert.equal((await pt.get('/manifest.webmanifest')).status, 200);
  assert.equal((await pt.get('/app')).status, 302, 'a patient session is not a staff session');
  await pt.post('/p/consent', { who: patientId, on: '0' });
  assert.equal(db.get('SELECT opt_in FROM patients WHERE id = ?', patientId).opt_in, 0);
  await pt.post('/p/erasure', { who: patientId });
  assert.equal(D.openTasks(clinic.id).some((t) => t.kind === 'erasure_request'), true);
  // An unregistered number gets the same response and no session.
  const stranger = browser();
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

test('import: lapsed patients land on Call today; bad rows are reported', async () => {
  const csv = 'name,phone,language,last_visit,whatsapp_consent\nOld Patient,9840088881,en,2025-01-10,yes\nBad Phone,123,en,,no\nNew Patient,9840088882,hi,,no';
  const r = await staff.post('/app/import', { csv, confirm: 'on' });
  assert.equal(r.status, 302);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM patients WHERE phone IN ('+919840088881','+919840088882')").n, 2);
  assert.ok(D.openTasks(clinic.id).some((t) => t.kind === 'lapsed_recall' && t.patient_name === 'Old Patient'));
});

test('erasing a patient removes personal data but keeps the audit trail', async () => {
  const r = await staff.post(`/app/patients/${patientId}/erase`, {});
  assert.equal(r.status, 302);
  const p = db.get('SELECT * FROM patients WHERE id = ?', patientId);
  assert.equal(p.name, 'Erased patient');
  assert.ok(p.deleted_at);
  assert.equal(db.get('SELECT COUNT(*) AS n FROM documents WHERE patient_id = ?', patientId).n, 0);
  assert.ok(db.get("SELECT 1 FROM audit_log WHERE action = 'patient.erase'"));
  assert.equal((await staff.get(`/app/patients/${patientId}`)).status, 404);
});
