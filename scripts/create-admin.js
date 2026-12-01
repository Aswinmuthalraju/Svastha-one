// Add the clinic admin account to a database that has none (for example one upgraded from release 1).
//   ADMIN_PASSWORD='...' node --env-file-if-exists=.env scripts/create-admin.js "Name" email@example.com [clinic-slug]
import * as db from '../src/db.js';
import { createUser, addMembership } from '../src/bootstrap.js';
import { audit } from '../src/lib/audit.js';

const [name, email, slug] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD;
if (!name || !email || !password) { console.error('Usage: ADMIN_PASSWORD=... node scripts/create-admin.js "Name" email [clinic-slug]'); process.exit(1); }
db.open();
const clinics = slug ? db.all('SELECT id, name FROM clinics WHERE slug = ?', slug) : db.all('SELECT id, name FROM clinics');
if (!clinics.length) { console.error('No matching clinic. On a fresh install use the setup wizard at /.'); process.exit(1); }
db.tx(() => {
  const uid = db.get('SELECT id FROM users WHERE email = ?', email.toLowerCase())?.id || createUser({ name, email, password });
  for (const c of clinics) {
    if (db.get('SELECT 1 FROM memberships WHERE user_id = ? AND clinic_id = ?', uid, c.id)) { console.log(`Skipped ${c.name}: that account already has a role there.`); continue; }
    addMembership(uid, c.id, 'admin');
    audit({ clinicId: c.id, action: 'team.add', entity: 'user', entityId: uid, meta: { role: 'admin', via: 'script' } });
    console.log(`Admin added to ${c.name}.`);
  }
});
