import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { migrate, VERSION } from '../src/migrations.js';

const schema = fs.readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8');
const legacy = fs.readFileSync(new URL('./fixtures/schema-v1.sql', import.meta.url), 'utf8');

test('a first-release database upgrades without losing data', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(legacy);
  db.exec(`
    INSERT INTO orgs VALUES ('o','Org','2026-01-01');
    INSERT INTO clinics (id,org_id,name,slug,plan,message_quota,created_at) VALUES ('a','o','A','a','starter',500,'2026-01-01'),('b','o','B','b','growth',1500,'2026-01-02'),('c','o','C','c','multi',1500,'2026-01-03');
    INSERT INTO users VALUES ('u','x@y.in','X','h','2026-01-01'),('v','z@y.in','Z','h','2026-01-01');
    INSERT INTO memberships (user_id,clinic_id,role,qualification) VALUES ('u','a','owner','BDS'),('v','a','front_desk',NULL);
    INSERT INTO patients (id,clinic_id,name,phone,created_at) VALUES ('p','a','P','+919840000000','2026-01-01');
    INSERT INTO appointments (id,clinic_id,patient_id,starts_at,ends_at,created_at) VALUES ('ap','a','p','2026-01-01T05:00:00Z','2026-01-01T05:30:00Z','2026-01-01');
    INSERT INTO documents (id,clinic_id,patient_id,kind,title,created_at) VALUES ('d','a','p','note','N','2026-01-01');
    INSERT INTO tasks (id,clinic_id,patient_id,kind,created_at) VALUES ('t','a','p','no_reply','2026-01-01');
  `);
  migrate(db, schema);
  const rows = (sql) => db.prepare(sql).all().map((r) => ({ ...r }));
  assert.deepEqual(rows('SELECT plan, discover, message_quota FROM clinics ORDER BY id'), [{ plan: 'core', discover: 0, message_quota: 1000 }, { plan: 'retain', discover: 1, message_quota: 1000 }, { plan: 'retain', discover: 1, message_quota: 1000 }]);
  assert.deepEqual(rows('SELECT role, is_dentist FROM memberships ORDER BY role'), [{ role: 'front_desk', is_dentist: 0 }, { role: 'owner', is_dentist: 1 }]);
  for (const t of ['patients', 'appointments', 'documents', 'tasks']) assert.equal(rows(`SELECT COUNT(*) AS n FROM ${t}`)[0].n, 1, t);
  assert.equal(rows('PRAGMA foreign_key_check').length, 0);
  assert.equal(rows('PRAGMA user_version')[0].user_version, VERSION);
  db.exec("INSERT INTO memberships (user_id,clinic_id,role) VALUES ('u','b','admin'),('v','b','lab')");
  db.exec("INSERT INTO tasks (id,clinic_id,patient_id,kind,created_at) VALUES ('t2','a','p','no_show','2026-01-02')");
  db.exec("DELETE FROM patients WHERE id = 'p'");
  assert.equal(rows('SELECT COUNT(*) AS n FROM appointments')[0].n, 0, 'cascades survive the rebuild');
  migrate(db, schema); // running again changes nothing
});
