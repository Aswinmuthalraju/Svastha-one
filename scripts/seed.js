// Demo data: node scripts/seed.js [--reset]
// Everything here is fictional. Names, numbers and fees are invented for demonstration.
import fs from 'node:fs';
import { config } from '../src/config.js';
import * as db from '../src/db.js';

if (process.argv.includes('--reset')) {
  for (const f of [config.dbPath, `${config.dbPath}-wal`, `${config.dbPath}-shm`]) fs.rmSync(f, { force: true });
}
db.open();
if (db.get('SELECT 1 FROM users LIMIT 1')) { console.log('Database already has data. Run `npm run reset` to start over.'); process.exit(0); }

const { createClinic, createUser } = await import('../src/bootstrap.js');
const D = await import('../src/domain.js');
const { id } = await import('../src/lib/ids.js');
const { localDate, localToIso, addDaysDate, addDays, addHours, nowIso, addMonthsDate } = await import('../src/lib/dates.js');
const { ARTICLE_TEMPLATES } = await import('../src/lib/articles.js');
const { tick } = await import('../src/scheduler.js');

const now = nowIso();
const today = localDate();
const iso = (offsetDays, hhmm) => localToIso(addDaysDate(today, offsetDays), hhmm);
// Next day the clinic is open (skips Sunday) so scheduling passes the real availability check.
const openIso = (offsetDays, hhmm) => { let d = addDaysDate(today, offsetDays); while (new Date(`${d}T12:00:00+05:30`).getUTCDay() === 0) d = addDaysDate(d, 1); return localToIso(d, hhmm); };

const PASSWORD = 'svastha-demo-1';
const owner = createUser({ name: 'Dr. Priya Raman', email: 'priya@sunrise-demo.test', password: PASSWORD });
const desk = createUser({ name: 'Kavitha S', email: 'desk@sunrise-demo.test', password: PASSWORD });
const dentist2 = createUser({ name: 'Dr. Arun Menon', email: 'arun@sunrise-demo.test', password: PASSWORD });

const main = createClinic({ orgName: 'Sunrise Dental Group', name: 'Sunrise Dental Clinic', slug: 'sunrise-dental', city: 'Chennai', address: '14, Lake View Road, Mylapore, Chennai 600004', phone: '+914424991234', plan: 'multi', ownerUserId: owner });
const second = createClinic({ orgId: main.orgId, name: 'Sunrise Dental Clinic Anna Nagar', slug: 'sunrise-anna-nagar', city: 'Chennai', address: '22, 2nd Avenue, Anna Nagar, Chennai 600040', phone: '+914426281200', plan: 'multi', ownerUserId: owner });
db.run('UPDATE clinics SET message_quota = 1500 WHERE id IN (?,?)', main.clinicId, second.clinicId);
db.run("UPDATE memberships SET qualification = 'BDS, MDS (Endodontics)', council_reg = 'TN-31877' WHERE user_id = ?", owner);
db.run("INSERT INTO memberships (user_id, clinic_id, role) VALUES (?,?,'front_desk')", desk, main.clinicId);
db.run("INSERT INTO memberships (user_id, clinic_id, role, qualification, council_reg) VALUES (?,?,'dentist','BDS, MDS (Orthodontics)','TN-40212')", dentist2, main.clinicId);
const clinic = D.getClinic(main.clinicId);
const clinic2 = D.getClinic(second.clinicId);

const P = (c, name, phone, o = {}) => D.createPatient(c, { name, phone, lang: 'en', optIn: true, ...o }, { source: 'seed' });
const book = (c, p, startsAt, reason, status = 'booked') => {
  const aid = id('ap_');
  db.run('INSERT INTO appointments (id, clinic_id, patient_id, starts_at, ends_at, reason, status, source, created_at) VALUES (?,?,?,?,?,?,?,?,?)', aid, c.id, p.id, startsAt, addHours(startsAt, 0.5), reason, status, 'front_desk', now);
  return aid;
};

/* Today's schedule */
const divya = P(clinic, 'Divya Narayanan', '9000100001');
const imran = P(clinic, 'Imran Sheikh', '9000100002', { lang: 'hi' });
const farah = P(clinic, 'Farah Ali', '9000100003');
const suresh = P(clinic, 'Suresh Babu', '9000100004', { lang: 'ta' });
const gokul = P(clinic, 'Gokul R', '9000100005');
book(clinic, divya, iso(0, '09:30'), 'Check-up and cleaning', 'done');
book(clinic, imran, iso(0, '10:00'), 'Tooth pain', 'in_consult');
book(clinic, farah, iso(0, '10:30'), 'Scaling', 'arrived');
db.run("UPDATE appointments SET arrived_at = ? WHERE patient_id = ?", now, farah.id);
book(clinic, suresh, iso(0, '11:30'), 'Review', 'booked');
book(clinic, gokul, iso(0, '12:00'), 'Filling', 'booked');

/* Treatment stories */
const story = (c, p, name, total, fee, done, schedule = {}) => {
  const tid = D.createTreatment(c, p, { name, totalSittings: total, feePerSitting: fee });
  const ss = db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', tid);
  ss.slice(0, done).forEach((s, i) => db.run("UPDATE sittings SET status = 'done', done_at = ?, scheduled_at = ? WHERE id = ?", iso(-14 + i * 6, '11:00'), iso(-14 + i * 6, '11:00'), s.id));
  return ss;
};

const meera = P(clinic, 'Meera Krishnan', '9000200001');
const meeraS = story(clinic, meera, 'Root canal', 3, 3500, 1);
D.scheduleSitting(clinic, meeraS[1].id, openIso(2, '11:00'));

const ravi = P(clinic, 'Ravi Iyer', '9000200002');
const raviS = story(clinic, ravi, 'Dental implant', 3, 12000, 1);
db.run("UPDATE sittings SET status = 'missed', scheduled_at = ?, flagged_at = ? WHERE id = ?", iso(-2, '15:00'), now, raviS[1].id);
D.openTask(clinic.id, ravi.id, 'no_reply', 'sitting', raviS[1].id, 'Missed the sitting. Call to rebook.');

const anita = P(clinic, 'Anita Rao', '9000200003');
const anitaS = story(clinic, anita, 'Clear aligners', 6, 5000, 2);
db.run("UPDATE sittings SET status = 'reschedule_requested', flagged_at = ? WHERE id = ?", now, anitaS[2].id);
D.openTask(clinic.id, anita.id, 'reschedule', 'sitting', anitaS[2].id, 'Asked to reschedule. Offer new times.');

const joseph = P(clinic, 'Joseph D\'Souza', '9000200004', { optIn: false });
const josephS = story(clinic, joseph, 'Crown', 2, 4000, 0);
D.scheduleSitting(clinic, josephS[0].id, openIso(3, '16:00'));
db.run('UPDATE sittings SET reminder_sent_at = ?, flagged_at = ? WHERE id = ?', now, now, josephS[0].id);
D.openTask(clinic.id, joseph.id, 'no_reply', 'sitting', josephS[0].id, 'No WhatsApp consent. Call to remind about sitting 1 of 2.');

const sunita = P(clinic, 'Sunita Nair', '9000200005');
const po = D.createPostop(clinic, sunita, 'wisdom tooth extraction', addHours(now, -26));
db.run("UPDATE postops SET sent_at = ?, reply = '2', flagged = 1 WHERE id = ?", addHours(now, -2), po);
D.openTask(clinic.id, sunita.id, 'postop_flag', 'postop', po, 'Reported pain or swelling after wisdom tooth extraction. Call today.');
db.run("INSERT INTO documents (id, clinic_id, patient_id, kind, title, body, shared, created_by, created_at) VALUES (?,?,?,?,?,?,1,?,?)", id('doc_'), clinic.id, sunita.id, 'prescription', 'After extraction', 'Rest today. Cold compress on the cheek for 10 minutes at a time. Soft, cool food. Do not rinse hard or use a straw for 24 hours. Call the clinic if bleeding does not slow or swelling increases.', owner, now);

const karthik = P(clinic, 'Karthik Subramanian', '9000200006');
db.run('UPDATE patients SET last_visit_on = ? WHERE id = ?', addMonthsDate(today, -14), karthik.id);
const rr = db.get('SELECT id FROM recall_rules WHERE clinic_id = ? ORDER BY interval_months LIMIT 1', clinic.id);
const lapsedRecall = id('rl_');
db.run("INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on, status, nudged_at, lapsed_at) VALUES (?,?,?,?,?,'lapsed',?,?)", lapsedRecall, clinic.id, karthik.id, rr.id, addMonthsDate(today, -8), addDays(now, -60), addDays(now, -38));
D.openTask(clinic.id, karthik.id, 'lapsed_recall', 'recall', lapsedRecall, 'Routine cleaning overdue. No booking after the reminder.');

/* A household sharing one phone */
const lakshmi = P(clinic, 'Lakshmi Venkat', '9000300001');
const arjun = P(clinic, 'Arjun Venkat', '9000300001', { dob: '2016-04-02' });
for (const p of [lakshmi, arjun]) {
  db.run('UPDATE patients SET last_visit_on = ? WHERE id = ?', addMonthsDate(today, -5), p.id);
  for (const r of db.all('SELECT * FROM recall_rules WHERE clinic_id = ?', clinic.id)) db.run('INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on) VALUES (?,?,?,?,?)', id('rl_'), clinic.id, p.id, r.id, addMonthsDate(addMonthsDate(today, -5), r.interval_months));
}

/* Recovered-revenue history for the reports page */
const rec = [[-150, 'sitting', 3500], [-140, 'recall', 800], [-120, 'sitting', 12000], [-105, 'recall', 800], [-100, 'recall', 800], [-80, 'sitting', 5000], [-62, 'sitting', 3500], [-55, 'recall', 800], [-40, 'sitting', 12000], [-35, 'recall', 800], [-28, 'sitting', 4000], [-15, 'sitting', 5000], [-9, 'recall', 800], [-4, 'sitting', 3500]];
for (const [d, kind, amt] of rec) db.run('INSERT INTO recoveries (id, clinic_id, patient_id, kind, amount, created_at) VALUES (?,?,?,?,?,?)', id('rc_'), clinic.id, divya.id, kind, amt, addDays(now, d));

/* Public site and education content */
db.run('UPDATE sites SET about = ?, services_json = ?, published = 1, updated_at = ? WHERE clinic_id = ?',
  'Sunrise Dental Clinic is a general and specialist dental practice in Mylapore, Chennai. Our dentists treat adults and children and see patients by appointment.',
  JSON.stringify([{ name: 'Check-up and cleaning', fee_min: 600, fee_max: 1500 }, { name: 'Tooth-coloured filling', fee_min: 1000, fee_max: 3000 }, { name: 'Root canal treatment', fee_min: 3500, fee_max: 9000 }, { name: 'Dental implant (per tooth)', fee_min: 25000, fee_max: 60000 }, { name: 'Clear aligners', fee_min: 60000, fee_max: 180000 }]), now, clinic.id);
for (const [i, t] of ARTICLE_TEMPLATES.slice(0, 3).entries())
  db.run('INSERT INTO articles (id, clinic_id, template_key, slug, title, body, status, approved_by, approved_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', id('ar_'), clinic.id, t.key, t.key, t.title, t.body, i < 2 ? 'approved' : 'draft', i < 2 ? owner : null, i < 2 ? now : null, now);

/* Second location */
const nisha = P(clinic2, 'Nisha Paul', '9000400001');
const nishaS = story(clinic2, nisha, 'Root canal', 3, 4000, 1);
D.scheduleSitting(clinic2, nishaS[1].id, openIso(4, '10:00'));
db.run('INSERT INTO recoveries (id, clinic_id, patient_id, kind, amount, created_at) VALUES (?,?,?,?,?,?)', id('rc_'), clinic2.id, nisha.id, 'sitting', 4000, addDays(now, -6));

// Let the engine run once so reminders for sittings in the window go out.
await tick();

console.log(`
Demo data created.

  Clinic staff sign-in  http://localhost:${config.port}/login
    Owner       priya@sunrise-demo.test   ${PASSWORD}
    Front desk  desk@sunrise-demo.test    ${PASSWORD}
    Dentist     arun@sunrise-demo.test    ${PASSWORD}

  Patient app           http://localhost:${config.port}/p/login   (phone 90002 00001 is Meera)
  Public clinic page    http://localhost:${config.port}/c/sunrise-dental
  Online booking        http://localhost:${config.port}/c/sunrise-dental/book
`);
