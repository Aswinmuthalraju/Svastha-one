/** The clinic's own bills, fee schedule, payments and expenses. Whole rupees. */
import * as db from '../db.js';
import { id } from '../lib/ids.js';
import { nowIso, localDate, localToIso, addDaysDate, addMonthsDate } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { UserError } from '../domain.js';
import { nextCounter } from './counters.js';

export const METHODS = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank transfer' };
export const FEE_TYPES = { consultation: 'Consultation', treatment: 'Treatment', material: 'Material / Lab' };
export const EXPENSE_CATEGORIES = ['Salaries', 'Rent', 'Dental materials', 'Lab work', 'Equipment', 'Utilities', 'Software', 'Marketing', 'Other'];
const need = (c, m, s) => { if (!c) throw new UserError(m, s); };
const whole = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : NaN; };

/* ---------- fee schedule ---------- */
export const listFeeSchedule = (clinicId) => db.all(
  'SELECT * FROM fee_schedule WHERE clinic_id = ? AND active = 1 ORDER BY CASE item_type WHEN \'consultation\' THEN 0 WHEN \'treatment\' THEN 1 ELSE 2 END, name',
  clinicId
);

export function addFeeItem(clinic, { itemType, name, defaultAmount, taxable = false }, by = {}) {
  need(FEE_TYPES[itemType], 'Choose a fee type.');
  const label = String(name || '').trim().slice(0, 100);
  need(label.length >= 2, 'Enter an item name.');
  const amt = whole(defaultAmount);
  need(amt >= 0 && amt <= 10_000_000, 'Enter a valid default amount.');
  const fid = id('fs_');
  db.run('INSERT INTO fee_schedule (id, clinic_id, item_type, name, default_amount, taxable, active, created_at) VALUES (?,?,?,?,?,?,1,?)',
    fid, clinic.id, itemType, label, amt, taxable ? 1 : 0, nowIso());
  audit({ clinicId: clinic.id, ...by.actor, action: 'fee_schedule.add', entity: 'fee_schedule', entityId: fid, meta: { label, amt } });
  return fid;
}

export function removeFeeItem(clinic, feeId, by = {}) {
  const r = db.run('UPDATE fee_schedule SET active = 0 WHERE id = ? AND clinic_id = ? AND active = 1', feeId, clinic.id);
  need(r.changes === 1, 'Fee item not found.', 404);
  audit({ clinicId: clinic.id, ...by.actor, action: 'fee_schedule.remove', entity: 'fee_schedule', entityId: feeId });
}

/* ---------- invoices & payments ---------- */
export const getInvoice = (clinicId, invoiceId) => {
  const inv = db.get(
    `SELECT i.*, p.name AS pname, p.phone, u.name AS dentist_name, m.qualification AS dentist_qual, m.council_reg AS dentist_reg
     FROM invoices i
     JOIN patients p ON p.id = i.patient_id
     LEFT JOIN users u ON u.id = i.dentist_id
     LEFT JOIN memberships m ON m.user_id = i.dentist_id AND m.clinic_id = i.clinic_id
     WHERE i.id = ? AND i.clinic_id = ?`,
    invoiceId, clinicId
  );
  if (!inv) return null;
  inv.items = db.all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid', inv.id);
  inv.payments = db.all('SELECT * FROM payments WHERE invoice_id = ? ORDER BY created_at, rowid', inv.id);
  return inv;
};

export function createInvoice(clinic, patient, { items, discount = 0, discountReason = '', tax = 0, dentistId = null, note = '' }, userId, by = {}) {
  const lines = items.map((l) => ({
    description: String(l.description || '').trim().slice(0, 120),
    toothCode: String(l.toothCode || '').trim().slice(0, 8) || null,
    toothTreatmentId: String(l.toothTreatmentId || '').trim() || null,
    qty: whole(l.qty || 1),
    unit: whole(l.unitPrice)
  })).filter((l) => l.description);
  need(lines.length, 'Add at least one item.');
  for (const l of lines) need(l.qty >= 1 && l.qty <= 999 && l.unit >= 0 && l.unit <= 10_000_000, `Check the quantity and price for "${l.description}".`);
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unit, 0);
  const off = whole(discount || 0);
  need(off >= 0 && off <= subtotal, 'The discount cannot be more than the bill.');
  const taxAmt = clinic.gst_number ? whole(tax || 0) : 0;
  need(taxAmt >= 0 && taxAmt <= subtotal, 'Enter a valid tax amount.');
  const discReason = String(discountReason || '').trim().slice(0, 200) || null;
  const did = dentistId ? String(dentistId).trim() : null;
  const iid = id('in_');
  db.tx(() => {
    const year = localDate().slice(0, 4);
    const number = `INV-${year}-${String(nextCounter(clinic.id, `inv:${year}`)).padStart(4, '0')}`;
    const total = subtotal - off + taxAmt;
    db.run(
      'INSERT INTO invoices (id, clinic_id, number, patient_id, dentist_id, status, subtotal, discount, discount_reason, tax, total, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      iid, clinic.id, number, patient.id, did, total === 0 ? 'paid' : 'open', subtotal, off, discReason, taxAmt, total, String(note || '').trim().slice(0, 300) || null, userId, nowIso()
    );
    for (const l of lines) {
      db.run(
        'INSERT INTO invoice_items (id, clinic_id, invoice_id, description, tooth_code, tooth_treatment_id, qty, unit_price, amount) VALUES (?,?,?,?,?,?,?,?,?)',
        id('il_'), clinic.id, iid, l.description, l.toothCode, l.toothTreatmentId, l.qty, l.unit, l.qty * l.unit
      );
      if (l.toothTreatmentId) {
        db.run('UPDATE tooth_treatments SET invoice_id = ?, updated_at = ? WHERE id = ? AND clinic_id = ? AND patient_id = ?', iid, nowIso(), l.toothTreatmentId, clinic.id, patient.id);
      }
    }
    audit({ clinicId: clinic.id, ...by.actor, action: 'invoice.create', entity: 'invoice', entityId: iid, meta: { number, total } });
  });
  return getInvoice(clinic.id, iid);
}

export function addPayment(clinic, invoiceId, { amount, method }, userId, by = {}) {
  db.tx(() => {
    const inv = db.get('SELECT * FROM invoices WHERE id = ? AND clinic_id = ?', invoiceId, clinic.id);
    need(inv, 'Bill not found.', 404);
    need(inv.status === 'open', 'This bill is not open.');
    const n = whole(amount);
    need(n > 0 && n <= inv.total - inv.paid, `Enter an amount from 1 to ${inv.total - inv.paid}.`);
    need(METHODS[method], 'Choose how it was paid.');
    const year = localDate().slice(0, 4);
    const receiptNumber = `RCP-${year}-${String(nextCounter(clinic.id, `rcp:${year}`)).padStart(4, '0')}`;
    db.run(
      'INSERT INTO payments (id, clinic_id, invoice_id, amount, method, receipt_number, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
      id('py_'), clinic.id, inv.id, n, method, receiptNumber, userId, nowIso()
    );
    db.run("UPDATE invoices SET paid = paid + ?, status = CASE WHEN paid + ? >= total THEN 'paid' ELSE 'open' END WHERE id = ?", n, n, inv.id);
    audit({ clinicId: clinic.id, ...by.actor, action: 'invoice.payment', entity: 'invoice', entityId: inv.id, meta: { amount: n, receiptNumber } });
  });
}

/** A wrong bill is voided, never deleted. Money already received must be settled first. */
export function voidInvoice(clinic, invoiceId, reason, by = {}) {
  reason = String(reason || '').trim().slice(0, 200);
  need(reason.length >= 5, 'Give a reason for voiding the bill.');
  const r = db.run("UPDATE invoices SET status = 'void', void_reason = ? WHERE id = ? AND clinic_id = ? AND status != 'void' AND paid = 0", reason, invoiceId, clinic.id);
  need(r.changes === 1, 'Only a bill with no payments can be voided.');
  db.run('UPDATE tooth_treatments SET invoice_id = NULL WHERE invoice_id = ? AND clinic_id = ?', invoiceId, clinic.id);
  audit({ clinicId: clinic.id, ...by.actor, action: 'invoice.void', entity: 'invoice', entityId: invoiceId, meta: { reason } });
}

export function addExpense(clinic, { date, category, description, amount }, userId, by = {}) {
  need(/^\d{4}-\d{2}-\d{2}$/.test(date || '') && date <= localDate(), 'Choose the date the money was spent.');
  need(EXPENSE_CATEGORIES.includes(category), 'Choose a category.');
  const n = whole(amount);
  need(n > 0 && n <= 100_000_000, 'Enter the amount.');
  const eid = id('ex_');
  db.run('INSERT INTO expenses (id, clinic_id, spent_on, category, description, amount, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', eid, clinic.id, date, category, String(description || '').trim().slice(0, 200) || null, n, userId, nowIso());
  audit({ clinicId: clinic.id, ...by.actor, action: 'expense.create', entity: 'expense', entityId: eid });
}

/** Cash view for one clinic-local month 'YYYY-MM': money received, money spent, difference. */
export function finance(clinicId, month = localDate().slice(0, 7)) {
  const first = `${month}-01`;
  const next = addMonthsDate(first, 1);
  const [from, to] = [localToIso(first), localToIso(next)];
  const received = db.get(`SELECT COALESCE(SUM(y.amount),0) AS n FROM payments y JOIN invoices i ON i.id = y.invoice_id WHERE y.clinic_id = ? AND y.created_at >= ? AND y.created_at < ? AND i.status != 'void'`, clinicId, from, to).n;
  const spent = db.get('SELECT COALESCE(SUM(amount),0) AS n FROM expenses WHERE clinic_id = ? AND spent_on >= ? AND spent_on <= ?', clinicId, first, addDaysDate(next, -1)).n;
  const byCategory = db.all('SELECT category, SUM(amount) AS amount FROM expenses WHERE clinic_id = ? AND spent_on >= ? AND spent_on <= ? GROUP BY category ORDER BY amount DESC', clinicId, first, addDaysDate(next, -1));
  const due = db.get("SELECT COALESCE(SUM(total - paid),0) AS n FROM invoices WHERE clinic_id = ? AND status = 'open'", clinicId).n;
  return { month, income: received, expenses: spent, profit: received - spent, outstanding: due, byCategory };
}
