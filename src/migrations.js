/**
 * Schema upgrades. schema.sql always describes the latest shape; this file moves an older database
 * to it. PRAGMA user_version records where a database is. 0 with a clinics table means the first
 * release (plans starter/growth/multi, three roles).
 */
export const VERSION = 3;

const columns = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
const tableExists = (db, name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

/** SQLite cannot change a CHECK constraint, so copy the table into its new definition. */
function rebuild(db, schema, table, overrides = {}) {
  const ddl = new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`).exec(schema);
  if (!ddl) throw new Error(`No definition for ${table} in schema.sql`);
  const old = columns(db, table);
  db.exec(`CREATE TABLE ${table}__new (${ddl[1]}\n);`);
  const shared = columns(db, `${table}__new`).filter((c) => old.includes(c) || overrides[c]);
  db.exec(`INSERT INTO ${table}__new (${shared.join(',')}) SELECT ${shared.map((c) => overrides[c] || c).join(',')} FROM ${table};`);
  db.exec(`DROP TABLE ${table}; ALTER TABLE ${table}__new RENAME TO ${table};`);
}

function toV2(db, schema) {
  rebuild(db, schema, 'clinics', {
    plan: "CASE plan WHEN 'starter' THEN 'core' WHEN 'core' THEN 'core' ELSE 'retain' END",
    // Growth and Multi-Location included the website, which is now the Discover add-on.
    discover: "CASE WHEN plan IN ('growth','multi') THEN 1 ELSE 0 END",
    message_quota: '1000'
  });
  rebuild(db, schema, 'users');
  rebuild(db, schema, 'memberships', { is_dentist: "CASE WHEN role = 'owner' AND qualification IS NOT NULL THEN 1 ELSE 0 END" });
  rebuild(db, schema, 'appointments');
  rebuild(db, schema, 'tasks');
  rebuild(db, schema, 'documents');
}

function addColumnIfMissing(db, table, col, def) {
  if (tableExists(db, table) && !columns(db, table).includes(col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
  }
}

function toV3(db) {
  addColumnIfMissing(db, 'clinics', 'gst_number', 'TEXT');
  addColumnIfMissing(db, 'clinics', 'reg_number', 'TEXT');
  addColumnIfMissing(db, 'tooth_conditions', 'dentition_type', "TEXT NOT NULL DEFAULT 'adult'");
  addColumnIfMissing(db, 'tooth_conditions', 'severity', 'TEXT');
  addColumnIfMissing(db, 'tooth_conditions', 'patient_note', 'TEXT');
  addColumnIfMissing(db, 'invoices', 'dentist_id', 'TEXT');
  addColumnIfMissing(db, 'invoices', 'discount_reason', 'TEXT');
  addColumnIfMissing(db, 'invoices', 'tax', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'invoice_items', 'tooth_code', 'TEXT');
  addColumnIfMissing(db, 'invoice_items', 'tooth_treatment_id', 'TEXT');
  addColumnIfMissing(db, 'payments', 'receipt_number', 'TEXT');
}

export function migrate(db, schema) {
  const at = db.prepare('PRAGMA user_version').get().user_version;
  const legacy = at < 2 && tableExists(db, 'clinics') && !columns(db, 'clinics').includes('discover');
  if (legacy) {
    // Foreign keys must be off while parent tables are swapped; this cannot change inside a transaction.
    db.exec('PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON;');
    db.exec('BEGIN IMMEDIATE');
    try {
      toV2(db, schema);
      const broken = db.prepare('PRAGMA foreign_key_check').all();
      if (broken.length) throw new Error(`Migration would break ${broken.length} references`);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    finally { db.exec('PRAGMA legacy_alter_table = OFF; PRAGMA foreign_keys = ON;'); }
  }
  if (at < 3 && tableExists(db, 'clinics')) toV3(db);
  db.exec(schema); // creates new tables and any indexes dropped by a rebuild
  db.exec(`PRAGMA user_version = ${VERSION}`);
}
