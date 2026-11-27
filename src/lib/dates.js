// All times are stored as UTC ISO strings. India has a single fixed offset (+05:30, no DST),
// so clinic-local conversion is exact without a timezone database.
const OFFSET_MIN = 330;
const TZ = 'Asia/Kolkata';

export const nowIso = () => new Date().toISOString();
export const addMs = (iso, ms) => new Date(new Date(iso).getTime() + ms).toISOString();
export const addHours = (iso, h) => addMs(iso, h * 3600e3);
export const addDays = (iso, d) => addMs(iso, d * 86400e3);

/** 'YYYY-MM-DD' + 'HH:MM' in clinic-local time to a UTC ISO string. */
export function localToIso(date, time = '00:00') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error('Invalid date or time');
  const d = new Date(`${date}T${time}:00+05:30`);
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date or time');
  return d.toISOString();
}
/** UTC ISO string to clinic-local 'YYYY-MM-DD'. */
export function localDate(iso = nowIso()) {
  return new Date(new Date(iso).getTime() + OFFSET_MIN * 60e3).toISOString().slice(0, 10);
}
export function localTime(iso) {
  return new Date(new Date(iso).getTime() + OFFSET_MIN * 60e3).toISOString().slice(11, 16);
}
export const weekday = (date) => new Date(`${date}T12:00:00+05:30`).getUTCDay();
export const addMonthsDate = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};
export const addDaysDate = (date, n) => new Date(new Date(`${date}T12:00:00Z`).getTime() + n * 86400e3).toISOString().slice(0, 10);

const f = (opts) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...opts });
const fmtDT = f({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const fmtD = f({ weekday: 'short', day: 'numeric', month: 'short' });
const fmtDY = f({ day: 'numeric', month: 'short', year: 'numeric' });
const fmtT = f({ hour: 'numeric', minute: '2-digit', hour12: true });
export const showDateTime = (iso) => (iso ? fmtDT.format(new Date(iso)) : '');
export const showDate = (iso) => (iso ? fmtD.format(new Date(iso)) : '');
export const showDateYear = (iso) => (iso ? fmtDY.format(new Date(iso)) : '');
export const showTime = (iso) => (iso ? fmtT.format(new Date(iso)) : '');
export const showLocalDate = (date) => (date ? fmtDY.format(new Date(`${date}T12:00:00+05:30`)) : '');
export const monthKey = (iso = nowIso()) => localDate(iso).slice(0, 7);
