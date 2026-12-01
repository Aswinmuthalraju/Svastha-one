import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { migrate } from './migrations.js';

const here = path.dirname(fileURLToPath(import.meta.url));

let db;
const cache = new Map();

export function open(file = config.dbPath) {
  if (db) return db;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db, fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  return db;
}

export function close() {
  if (db) db.close();
  db = undefined;
  cache.clear();
}

function stmt(sql) {
  open();
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}

/** Return all rows as plain objects. */
export const all = (sql, ...params) => stmt(sql).all(...params).map((r) => ({ ...r }));
/** Return the first row or undefined. */
export const get = (sql, ...params) => { const r = stmt(sql).get(...params); return r ? { ...r } : undefined; };
/** Run a write. Returns { changes }. */
export const run = (sql, ...params) => { const r = stmt(sql).run(...params); return { changes: Number(r.changes) }; };

let depth = 0;
/** Run fn inside a transaction (nested calls join the outer one). */
export function tx(fn) {
  open();
  if (depth > 0) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try { const out = fn(); db.exec('COMMIT'); return out; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
  finally { depth--; }
}
