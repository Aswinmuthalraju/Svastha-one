/** Opt-in summaries for staff: a daily WhatsApp line and a monthly email report. */
import * as db from '../db.js';
import * as D from '../domain.js';
import { nowIso, localDate, localToIso, addDaysDate, addDays } from '../lib/dates.js';
import { sendStaffMessage } from '../lib/whatsapp/index.js';
import { sendMail } from '../lib/mail.js';
import { finance } from './billing.js';

const once = (key) => db.run('INSERT OR IGNORE INTO sent_summaries (key, created_at) VALUES (?,?)', key, nowIso()).changes === 1;
const rupees = (n) => `₹${new Intl.NumberFormat('en-IN').format(n)}`;

export function monthlyText(clinic, month) {
  const f = finance(clinic.id, month);
  const r = D.report(clinic.id, addDays(nowIso(), -30));
  return [`${clinic.name}: summary for ${month}`, '', `Money received: ${rupees(f.income)}`, `Expenses: ${rupees(f.expenses)}`, `Difference: ${rupees(f.profit)}`, '',
    'Last 30 days', `Appointments: ${r.appts}`, `No-shows: ${r.noShow}`,
    ...(clinic.plan === 'retain' ? [`Sittings recovered: ${r.sittingsRecovered}`, `Recalls converted: ${r.recallsConverted}`, `Estimated recovered revenue: ${rupees(r.revenue)}`] : [])].join('\n');
}

export async function sendSummaries(now = nowIso()) {
  const today = localDate(now);
  const owners = db.all(`SELECT u.id, u.email, u.phone, u.ui_lang, u.prefs_json, m.clinic_id FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.role = 'owner' AND m.active = 1 AND u.prefs_json != '{}'`);
  for (const o of owners) {
    let prefs = {}; try { prefs = JSON.parse(o.prefs_json); } catch { continue; }
    const clinic = D.getClinic(o.clinic_id);
    try {
      if (prefs.dailyWhatsApp && o.phone && once(`daily:${o.id}:${clinic.id}:${today}`)) {
        const n = db.get("SELECT COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND starts_at < ? AND status != 'cancelled'", clinic.id, localToIso(today), localToIso(addDaysDate(today, 1))).n;
        const calls = D.openTasks(clinic.id).length;
        await sendStaffMessage(o.phone, 'staff_daily', { clinic: clinic.name, what: `${n} appointments, ${calls} open calls.` }, 'en');
      }
      if (prefs.monthlyEmail && today.endsWith('-01') && once(`monthly:${o.id}:${clinic.id}:${today}`)) {
        const month = addDaysDate(today, -1).slice(0, 7);
        await sendMail({ to: o.email, subject: `${clinic.name}: ${month} summary`, text: monthlyText(clinic, month) });
      }
    } catch (e) { console.error('[summary] failed', clinic.id, e.message); }
  }
}
