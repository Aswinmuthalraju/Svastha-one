// Consistent copy of the database and the encrypted files:  npm run backup [destination-folder]
// FILE_KEY is NOT included. Store it separately: without it the files cannot be read.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.js';
import * as db from '../src/db.js';

const dest = path.resolve(process.argv[2] || './backups', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(dest, { recursive: true, mode: 0o700 });
db.open().prepare('VACUUM INTO ?').run(path.join(dest, 'svastha.db'));
if (fs.existsSync(config.filesDir)) fs.cpSync(config.filesDir, path.join(dest, 'files'), { recursive: true });
console.log(`Backup written to ${dest}`);
