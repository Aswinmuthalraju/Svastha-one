PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS orgs (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinics (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  city TEXT, address TEXT, phone TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  default_lang TEXT NOT NULL DEFAULT 'en',
  plan TEXT NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter','growth','multi')),
  slot_minutes INTEGER NOT NULL DEFAULT 30,
  hours_json TEXT NOT NULL DEFAULT '{}',
  reminder_days_before INTEGER NOT NULL DEFAULT 2,
  postop_hours INTEGER NOT NULL DEFAULT 24,
  message_quota INTEGER NOT NULL DEFAULT 500,
  fee_recall INTEGER NOT NULL DEFAULT 800,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','dentist','front_desk')),
  council_reg TEXT, qualification TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, clinic_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('staff','patient')),
  user_id TEXT,
  phone TEXT,
  clinic_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  dob TEXT,
  household_id TEXT,
  notes TEXT,
  opt_in INTEGER NOT NULL DEFAULT 0,
  opt_in_at TEXT,
  last_visit_on TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_patients_clinic ON patients(clinic_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);

CREATE TABLE IF NOT EXISTS treatments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id TEXT,
  name TEXT NOT NULL,
  total_sittings INTEGER NOT NULL DEFAULT 1,
  fee_per_sitting INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','abandoned')),
  created_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_treatments_clinic ON treatments(clinic_id, status);

CREATE TABLE IF NOT EXISTS sittings (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  treatment_id TEXT NOT NULL REFERENCES treatments(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'unscheduled'
    CHECK (status IN ('unscheduled','scheduled','confirmed','reschedule_requested','no_reply','done','missed')),
  reminder_sent_at TEXT,
  reply TEXT,
  flagged_at TEXT,
  done_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sittings_due ON sittings(clinic_id, status, scheduled_at);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id TEXT,
  sitting_id TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'booked'
    CHECK (status IN ('booked','arrived','in_consult','done','no_show','cancelled')),
  source TEXT NOT NULL DEFAULT 'front_desk',
  arrived_at TEXT,
  reminder_sent_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appt_clinic_time ON appointments(clinic_id, starts_at);

CREATE TABLE IF NOT EXISTS recall_rules (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  interval_months INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS recalls (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL REFERENCES recall_rules(id) ON DELETE CASCADE,
  due_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','nudged','booked','lapsed','done')),
  nudged_at TEXT,
  lapsed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_recalls_clinic ON recalls(clinic_id, status, due_on);

CREATE TABLE IF NOT EXISTS postops (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  procedure TEXT NOT NULL,
  performed_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  sent_at TEXT,
  reply TEXT,
  flagged INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_postops_due ON postops(clinic_id, sent_at, due_at);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('no_reply','lapsed_recall','postop_flag','reschedule','erasure_request')),
  ref_type TEXT, ref_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT,
  outcome TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_open ON tasks(clinic_id, resolved_at);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT REFERENCES patients(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('out','in')),
  template TEXT,
  lang TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  ref_type TEXT, ref_id TEXT,
  provider_id TEXT,
  error TEXT,
  dedupe_key TEXT UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_clinic ON messages(clinic_id, created_at);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('prescription','xray','report','note')),
  title TEXT NOT NULL,
  body TEXT,
  mime TEXT, path TEXT, size INTEGER,
  shared INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_docs_patient ON documents(clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS recoveries (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('sitting','recall')),
  amount INTEGER NOT NULL,
  ref_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recoveries ON recoveries(clinic_id, created_at);

CREATE TABLE IF NOT EXISTS consents (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  granted INTEGER NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clinic_id TEXT,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  entity TEXT, entity_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_clinic ON audit_log(clinic_id, created_at);

CREATE TABLE IF NOT EXISTS patient_otps (
  phone TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  template_key TEXT,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  approved_by TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (clinic_id, slug)
);

CREATE TABLE IF NOT EXISTS sites (
  clinic_id TEXT PRIMARY KEY REFERENCES clinics(id) ON DELETE CASCADE,
  about TEXT NOT NULL DEFAULT '',
  services_json TEXT NOT NULL DEFAULT '[]',
  google_maps_url TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
