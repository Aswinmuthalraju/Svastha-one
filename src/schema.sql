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
  plan TEXT NOT NULL DEFAULT 'core' CHECK (plan IN ('core','retain')),
  discover INTEGER NOT NULL DEFAULT 0,
  studio INTEGER NOT NULL DEFAULT 0,
  founding INTEGER NOT NULL DEFAULT 0,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly','yearly')),
  trial_ends_on TEXT,
  logo_path TEXT, logo_mime TEXT,
  accent TEXT NOT NULL DEFAULT 'cobalt',
  tagline TEXT,
  receptionist_on INTEGER NOT NULL DEFAULT 1,
  templates_off TEXT NOT NULL DEFAULT '[]',
  setup_done_at TEXT,
  slot_minutes INTEGER NOT NULL DEFAULT 30,
  hours_json TEXT NOT NULL DEFAULT '{}',
  reminder_days_before INTEGER NOT NULL DEFAULT 2,
  postop_hours INTEGER NOT NULL DEFAULT 24,
  message_quota INTEGER NOT NULL DEFAULT 1000,
  fee_recall INTEGER NOT NULL DEFAULT 800,
  gst_number TEXT,
  reg_number TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  phone TEXT,
  ui_lang TEXT,
  prefs_json TEXT NOT NULL DEFAULT '{}',
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','owner','dentist','front_desk','lab')),
  council_reg TEXT, qualification TEXT,
  is_dentist INTEGER NOT NULL DEFAULT 0,
  signature_line TEXT, postop_note TEXT,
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
  no_show_reason TEXT,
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
  kind TEXT NOT NULL CHECK (kind IN ('no_reply','no_show','lapsed_recall','postop_flag','reschedule','erasure_request','enquiry')),
  ref_type TEXT, ref_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT,
  outcome TEXT,
  approved_by TEXT,
  approved_at TEXT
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
  kind TEXT NOT NULL CHECK (kind IN ('prescription','xray','report','note','lab','consent')),
  title TEXT NOT NULL,
  body TEXT,
  mime TEXT, path TEXT, size INTEGER,
  shared INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at TEXT NOT NULL,
  addendum_of TEXT,
  lab_order_id TEXT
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

/* ---------- patient timeline events that must survive (only an admin may delete) ---------- */
CREATE TABLE IF NOT EXISTS patient_events (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('no_show')),
  appointment_id TEXT,
  dentist_id TEXT,
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_patient ON patient_events(clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS tooth_conditions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentition_type TEXT NOT NULL DEFAULT 'adult',
  tooth_code TEXT NOT NULL,
  condition TEXT NOT NULL,
  severity TEXT,
  notes TEXT,
  patient_note TEXT,
  recorded_by TEXT,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_teeth_patient ON tooth_conditions(clinic_id, patient_id, tooth_code);

CREATE TABLE IF NOT EXISTS tooth_extra (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentition_type TEXT NOT NULL DEFAULT 'adult' CHECK (dentition_type IN ('adult','primary')),
  tooth_code TEXT NOT NULL,
  anchor_tooth TEXT NOT NULL,
  position_label TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (clinic_id, patient_id, tooth_code)
);

CREATE TABLE IF NOT EXISTS tooth_treatments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  tooth_code TEXT NOT NULL,
  treatment_name TEXT NOT NULL,
  fee INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','done')),
  invoice_id TEXT,
  recorded_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tooth_tx_patient ON tooth_treatments(clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS lab_orders (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id TEXT NOT NULL,
  test_type TEXT NOT NULL,
  tooth_code TEXT,
  urgency TEXT NOT NULL DEFAULT 'routine' CHECK (urgency IN ('routine','urgent')),
  instructions TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','in_progress','completed','rejected')),
  result_summary TEXT,
  result_pdf_doc_id TEXT,
  reject_reason TEXT,
  delivery TEXT CHECK (delivery IN ('sent','print','handed_over')),
  completed_by TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  UNIQUE (clinic_id, order_code)
);
CREATE INDEX IF NOT EXISTS idx_lab_status ON lab_orders(clinic_id, status);

CREATE TABLE IF NOT EXISTS consent_forms (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  treatment_id TEXT,
  dentist_id TEXT NOT NULL,
  template_key TEXT NOT NULL,
  title TEXT NOT NULL,
  risks_text TEXT NOT NULL,
  benefits_text TEXT NOT NULL,
  alternatives_text TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','signed_digital','signed_paper_uploaded','voided')),
  sign_method TEXT,
  signer_name TEXT,
  signer_relation TEXT,
  signature_data_path TEXT,
  pdf_doc_id TEXT,
  signed_at TEXT,
  uploaded_by TEXT,
  token_hash TEXT,
  token_expires_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_consent_patient ON consent_forms(clinic_id, patient_id);

/* ---------- clinic billing and expenses (whole rupees) ---------- */
CREATE TABLE IF NOT EXISTS fee_schedule (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('consultation','treatment','material')),
  name TEXT NOT NULL,
  default_amount INTEGER NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fee_clinic ON fee_schedule(clinic_id, active);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void')),
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  void_reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (clinic_id, number)
);
CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  tooth_code TEXT,
  tooth_treatment_id TEXT,
  qty INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  amount INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('cash','upi','card','bank')),
  receipt_number TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_clinic ON payments(clinic_id, created_at);

/* ---------- structured prescriptions ---------- */
CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id TEXT NOT NULL,
  prescription_number TEXT NOT NULL,
  diagnosis TEXT,
  advice TEXT,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','amended')),
  addendum_of TEXT,
  shared INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (clinic_id, prescription_number)
);
CREATE INDEX IF NOT EXISTS idx_rx_patient ON prescriptions(clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS prescription_items (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  prescription_id TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  dose TEXT NOT NULL,
  frequency TEXT NOT NULL,
  duration TEXT NOT NULL,
  instructions TEXT
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  spent_on TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  amount INTEGER NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_clinic ON expenses(clinic_id, spent_on);

CREATE TABLE IF NOT EXISTS counters (
  clinic_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value INTEGER NOT NULL,
  PRIMARY KEY (clinic_id, key)
);

/* idempotency for scheduled summaries to staff */
CREATE TABLE IF NOT EXISTS sent_summaries (
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

/* clinic equipment condition, servicing and vendor contacts */
CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('chair','sterilization','imaging','handpiece','compressor','other')),
  location TEXT,
  status TEXT NOT NULL DEFAULT 'working' CHECK (status IN ('working','needs_service','out_of_order')),
  last_serviced_on TEXT,
  next_service_due TEXT,
  vendor_name TEXT,
  vendor_phone TEXT,
  note TEXT,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_equipment_clinic ON equipment(clinic_id, status, next_service_due);
