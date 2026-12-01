/**
 * Medical files on disk, encrypted with AES-256-GCM. Layout: "SVE1" | 12-byte IV | 16-byte tag |
 * ciphertext. Files written by the first release are plain and are still readable.
 * Back up FILE_KEY separately from the data: without it the files cannot be recovered.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { config } from '../config.js';
import { id } from './ids.js';

const MAGIC = Buffer.from('SVE1');
let key;
const fileKey = () => (key ||= scryptSync(config.fileKey, 'svastha-files-v1', 32));

export function sniff(b) {
  if (b.length > 4 && b.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

const resolve = (rel) => {
  const full = path.resolve(config.filesDir, rel);
  if (!full.startsWith(config.filesDir + path.sep)) throw new Error('Bad file path');
  return full;
};

/** Encrypt and store. Returns the relative path to keep in the database. */
export function saveFile(clinicId, buf, name = id('f_')) {
  const rel = path.join(clinicId, name);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', fileKey(), iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  fs.mkdirSync(path.dirname(resolve(rel)), { recursive: true });
  fs.writeFileSync(resolve(rel), Buffer.concat([MAGIC, iv, c.getAuthTag(), body]), { mode: 0o600 });
  return rel;
}

export function readFile(rel) {
  const raw = fs.readFileSync(resolve(rel));
  if (!raw.subarray(0, 4).equals(MAGIC)) return raw;
  const d = createDecipheriv('aes-256-gcm', fileKey(), raw.subarray(4, 16));
  d.setAuthTag(raw.subarray(16, 32));
  return Buffer.concat([d.update(raw.subarray(32)), d.final()]);
}

export const fileExists = (rel) => fs.existsSync(resolve(rel));
export const removeFile = (rel) => { if (rel) fs.rmSync(resolve(rel), { force: true }); };

/** Decode a data: URL from a form field (logo, signature). Returns { buf, mime } or null. */
export function fromDataUrl(value, { types = ['image/png', 'image/jpeg'], maxBytes = 500_000 } = {}) {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(value || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  const mime = sniff(buf);
  if (!mime || !types.includes(mime) || buf.length > maxBytes) return null;
  return { buf, mime };
}
