import { randomBytes, randomInt } from 'node:crypto';

export const id = (prefix = '') => prefix + randomBytes(9).toString('base64url');
export const token = (bytes = 24) => randomBytes(bytes).toString('base64url');
export const otp = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60);
