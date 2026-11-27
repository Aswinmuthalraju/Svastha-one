/** Normalise an Indian mobile number to E.164 (+91XXXXXXXXXX). Returns null if invalid. */
export function normalizePhone(input) {
  let d = String(input ?? '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = '91' + d;
  if (!/^91[6-9]\d{9}$/.test(d)) return null;
  return '+' + d;
}
export const maskPhone = (p) => (p ? p.slice(0, 3) + ' ••••• ' + p.slice(-3) : '');
