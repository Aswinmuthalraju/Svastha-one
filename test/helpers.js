process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = ':memory:';
process.env.SESSION_SECRET = 'test-secret';
process.env.UI_TAMIL = 'preview';
process.env.FILES_DIR = (await import('node:fs')).mkdtempSync((await import('node:path')).join((await import('node:os')).tmpdir(), 'svastha-test-'));

// Loaded after the environment is set, because config is read at import time.
const db = await import('../src/db.js');
const { createClinic, createUser } = await import('../src/bootstrap.js');
const D = await import('../src/domain.js');

db.open(':memory:');

let n = 0;
export function makeClinic(name, plan = 'retain') {
  name ||= `Test Clinic ${n + 1}`;
  n++;
  const uid = createUser({ name: 'Dr Test', email: `owner${n}@test.in`, password: 'password123' });
  const { clinicId } = createClinic({ name, city: 'Chennai', address: '1 Main Road', phone: '+919840000000', ownerUserId: uid, ownerIsDentist: true, plan });
  db.run("UPDATE memberships SET qualification = 'BDS', council_reg = 'TN-1234' WHERE user_id = ?", uid);
  return { clinic: D.getClinic(clinicId), uid };
}
export function makePatient(clinic, over = {}) {
  return D.createPatient(clinic, { name: 'Meera Krishnan', phone: '9840012345', optIn: true, ...over });
}
/** Next weekday (Mon to Fri) at least `daysAhead` days out, as a clinic-local date string. */
export function futureWeekday(daysAhead = 5) {
  const d = new Date(Date.now() + daysAhead * 86400e3);
  while ([0, 6].includes(new Date(d.getTime() + 330 * 60e3).getUTCDay())) d.setTime(d.getTime() + 86400e3);
  return new Date(d.getTime() + 330 * 60e3).toISOString().slice(0, 10);
}
export { db, D };
