import { config } from '../../config.js';
import { id } from '../ids.js';

/** Development provider: prints the message instead of sending it. */
export const sentLog = [];
export const consoleProvider = {
  name: 'console',
  async send({ to, body, template, secret }) {
    const entry = { to, template, body, at: new Date().toISOString() };
    sentLog.push(entry);
    if (sentLog.length > 200) sentLog.shift();
    if (!config.isProd && process.env.NODE_ENV !== 'test') {
      console.log(`[whatsapp:console] to ${to} (${template})\n  ${String(secret ? body : body).replace(/\n/g, '\n  ')}`);
    }
    return { id: id('console_') };
  }
};
