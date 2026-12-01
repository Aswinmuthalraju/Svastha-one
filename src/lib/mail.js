/** Email for staff summaries. "console" logs; "http" posts JSON to a transactional mail API. */
import { config } from '../config.js';

export const mailLog = [];
export async function sendMail({ to, subject, text }) {
  const { provider, sendUrl, apiKey, from } = config.mail;
  if (provider !== 'http') {
    mailLog.push({ to, subject, text }); if (mailLog.length > 100) mailLog.shift();
    if (!config.isProd && process.env.NODE_ENV !== 'test') console.log(`[mail:console] to ${to}: ${subject}`);
    return true;
  }
  const res = await fetch(sendUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ from, to, subject, text }), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Mail API responded ${res.status}`);
  return true;
}
