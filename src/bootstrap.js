import * as db from './db.js';
import { id, slugify } from './lib/ids.js';
import { nowIso } from './lib/dates.js';
import { hashPassword } from './lib/auth.js';
import { UserError } from './domain.js';

export const DEFAULT_HOURS = {
  1: ['09:30', '18:00'], 2: ['09:30', '18:00'], 3: ['09:30', '18:00'],
  4: ['09:30', '18:00'], 5: ['09:30', '18:00'], 6: ['09:30', '14:00']
};
export const DEFAULT_RECALLS = [
  { code: 'cleaning', label: 'Routine cleaning', interval_months: 6 },
  { code: 'checkup', label: 'Check-up and X-ray', interval_months: 12 }
];

export function createUser({ name, email, password }) {
  email = String(email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new UserError('Enter a valid email address.');
  if (String(password || '').length < 8) throw new UserError('Use a password of at least 8 characters.');
  if (db.get('SELECT id FROM users WHERE email = ?', email)) throw new UserError('That email is already registered.');
  const uid = id('u_');
  db.run('INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)', uid, email, String(name).trim(), hashPassword(password), nowIso());
  return uid;
}

/** Create a clinic with defaults. Pass orgId to add another location to an existing group. */
export function createClinic({ orgId, orgName, name, city = '', address = '', phone = '', plan = 'core', ownerUserId, ownerIsDentist = false, slug }) {
  const cid = id('cl_');
  return db.tx(() => {
    if (!orgId) { orgId = id('org_'); db.run('INSERT INTO orgs (id, name, created_at) VALUES (?,?,?)', orgId, orgName || name, nowIso()); }
    let s = slug || slugify(name);
    for (let i = 2; db.get('SELECT 1 FROM clinics WHERE slug = ?', s); i++) s = `${slugify(name)}-${i}`;
    db.run('INSERT INTO clinics (id, org_id, name, slug, city, address, phone, plan, hours_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      cid, orgId, name, s, city, address, phone, plan, JSON.stringify(DEFAULT_HOURS), nowIso());
    for (const r of DEFAULT_RECALLS)
      db.run('INSERT INTO recall_rules (id, clinic_id, code, label, interval_months) VALUES (?,?,?,?,?)', id('rr_'), cid, r.code, r.label, r.interval_months);
    db.run('INSERT INTO sites (clinic_id) VALUES (?)', cid);
    if (ownerUserId) addMembership(ownerUserId, cid, 'owner', { isDentist: ownerIsDentist });
    return { clinicId: cid, orgId, slug: s };
  });
}

export function addMembership(userId, clinicId, role, { qualification = null, councilReg = null, isDentist = false } = {}) {
  db.run('INSERT INTO memberships (user_id, clinic_id, role, qualification, council_reg, is_dentist) VALUES (?,?,?,?,?,?)',
    userId, clinicId, role, qualification || null, councilReg || null, role === 'owner' && isDentist ? 1 : 0);
}
