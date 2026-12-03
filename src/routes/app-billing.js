/** The clinic's bills and payments (reception and owner), and income and expenses (owner). */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, icon, rupees, stat, billingSubNav } from '../views/layout.js';
import { patientSelect, deleteControl } from '../views/components.js';
import { kpiStrip } from '../views/bento.js';
import { showDateYear, showDateTime, showLocalDate, localDate, addMonthsDate } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { renderPdf } from '../lib/pdf.js';
import { toCsv } from '../lib/csv.js';
import * as B from '../services/billing.js';
import { Router, by, loadPatient } from './util.js';

export const router = Router();

const invoiceTable = (rows, showPatient = true) => (rows.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Bill</th>${showPatient ? html`<th>Patient</th>` : ''}<th>Date</th><th class="right">Total</th><th class="right">Due</th><th>Status</th></tr></thead><tbody>
  ${rows.map((i) => html`<tr><td data-th="Bill"><a class="name mono" href="/app/billing/${i.id}">${i.number}</a></td>${showPatient ? html`<td data-th="Patient">${i.pname}</td>` : ''}<td data-th="Date">${showDateYear(i.created_at)}</td><td class="right num" data-th="Total">${rupees(i.total)}</td><td class="right num" data-th="Due">${i.status === 'open' ? rupees(i.total - i.paid) : '–'}</td><td data-th="Status">${statusChip(i.status)}</td></tr>`)}</tbody></table></div>` : empty('No bills', ''));

function newBillForm(req, p, services = []) {
  const clinic = req.staff.clinic;
  const treatments = p ? db.all("SELECT name, fee_per_sitting FROM treatments WHERE clinic_id = ? AND patient_id = ? AND status = 'active'", clinic.id, p.id) : [];
  const toothTxs = p ? db.all("SELECT id, tooth_code, treatment_name, fee FROM tooth_treatments WHERE clinic_id = ? AND patient_id = ? AND invoice_id IS NULL ORDER BY created_at", clinic.id, p.id) : [];
  const fees = B.listFeeSchedule(clinic.id);
  const docs = D.dentists(clinic.id);
  const suggested = [
    ...toothTxs.map((t) => ({ description: `${t.treatment_name} (Tooth ${t.tooth_code})`, toothCode: t.tooth_code, toothTreatmentId: t.id, unitPrice: t.fee })),
    ...treatments.map((t) => ({ description: t.name, toothCode: '', toothTreatmentId: '', unitPrice: t.fee_per_sitting }))
  ];
  const rows = Math.max(4, suggested.length + 1);
  return html`<form method="post" action="/app/billing" class="stack">
    <div class="form-grid">
      ${p ? html`<input type="hidden" name="patientId" value="${p.id}">` : html`<div class="field"><label for="patientId">Patient</label>${patientSelect(db.all('SELECT id, name, phone FROM patients WHERE clinic_id = ? AND deleted_at IS NULL ORDER BY name LIMIT 1500', clinic.id))}</div>`}
      ${docs.length ? html`<div class="field"><label for="bdent">Dentist <span class="opt">optional</span></label><select id="bdent" name="dentistId"><option value="">–</option>${docs.map((d) => html`<option value="${d.id}">${d.name}${d.council_reg ? ` (${d.council_reg})` : ''}</option>`)}</select></div>` : ''}
    </div>
    <datalist id="billitems">${fees.map((f) => html`<option value="${f.name}"></option>`)}${services.map((s) => html`<option value="${s.name}"></option>`)}${treatments.map((t) => html`<option value="${t.name}"></option>`)}</datalist>
    <div class="tablewrap"><table class="lines"><thead><tr><th>Item</th><th>Tooth</th><th>Qty</th><th>Price (₹)</th></tr></thead><tbody>${Array.from({ length: rows }, (_, i) => html`<tr><td><input name="description" aria-label="Item ${i + 1}" list="billitems" value="${suggested[i]?.description || ''}" ${i === 0 ? raw('required') : ''}><input type="hidden" name="toothTreatmentId" value="${suggested[i]?.toothTreatmentId || ''}"></td><td><input name="toothCode" aria-label="Tooth ${i + 1}" value="${suggested[i]?.toothCode || ''}" maxlength="8" style="width:68px" placeholder="36"></td><td><input name="qty" aria-label="Quantity ${i + 1}" type="number" min="1" value="1"></td><td><input name="unitPrice" aria-label="Price ${i + 1}" type="number" min="0" value="${suggested[i]?.unitPrice ?? ''}"></td></tr>`)}</tbody></table></div>
    <div class="form-grid">
      <div class="field"><label for="disc">Discount (₹)</label><input id="disc" name="discount" type="number" min="0" value="0"></div>
      <div class="field"><label for="dreason">Discount reason <span class="opt">optional</span></label><input id="dreason" name="discountReason" placeholder="Senior citizen / follow-up"></div>
      ${clinic.gst_number ? html`<div class="field"><label for="btax">GST / Tax (₹)</label><input id="btax" name="tax" type="number" min="0" value="0"></div>` : ''}
      <div class="field"><label for="bnote">Note <span class="opt">optional</span></label><input id="bnote" name="note"></div>
    </div>
    <div><button class="btn primary" type="submit">Create bill</button></div></form>`;
}
const servicesOf = (clinicId) => { try { return JSON.parse(db.get('SELECT services_json FROM sites WHERE clinic_id = ?', clinicId)?.services_json || '[]'); } catch { return []; } };

export function billingTab(req, p) {
  const rows = db.all('SELECT * FROM invoices WHERE clinic_id = ? AND patient_id = ? ORDER BY created_at DESC', req.staff.clinic.id, p.id);
  return html`<details class="panel" style="margin-bottom:16px" ${rows.length ? '' : raw('open')}><summary>${icon('plus')} New bill</summary><div style="margin-top:12px">${newBillForm(req, p, servicesOf(req.staff.clinic.id))}</div></details>${invoiceTable(rows, false)}`;
}

router.get('/billing', guard('billing'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const filter = ['open', 'paid', 'void'].includes(req.query.status) ? req.query.status : 'all';
  const rows = db.all(`SELECT i.*, p.name AS pname FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE i.clinic_id = ? ${filter === 'all' ? '' : 'AND i.status = ?'} ORDER BY i.created_at DESC LIMIT 200`, clinic.id, ...(filter === 'all' ? [] : [filter]));
  const today = localDate();
  const collected = db.all("SELECT method, SUM(amount) AS n FROM payments WHERE clinic_id = ? AND substr(datetime(created_at, '+330 minutes'), 1, 10) = ? GROUP BY method", clinic.id, today);
  const due = db.get("SELECT COALESCE(SUM(total - paid),0) AS n, COUNT(*) AS c FROM invoices WHERE clinic_id = ? AND status = 'open'", clinic.id);
  const tab = (k, l) => html`<a href="/app/billing?status=${k}" ${filter === k ? raw('aria-current="page"') : ''}>${l}</a>`;
  const collectedSum = collected.reduce((s, x) => s + x.n, 0);
  const totalCount = db.get("SELECT COUNT(*) AS c FROM invoices WHERE clinic_id = ? AND status != 'void'", clinic.id).c;
  const paidCount = Math.max(0, totalCount - due.c);
  const billKpis = [
    { label: 'Collected today', value: rupees(collectedSum), delta: collected.map((x) => `${B.METHODS[x.method]} ${rupees(x.n)}`).join(', ') || 'Nothing yet', deltaKind: collectedSum ? 'good' : '', barLabel: 'Paid bills', barPct: totalCount ? Math.round((paidCount / totalCount) * 100) : 100, barColor: 'mint' },
    { label: 'Still to collect', value: rupees(due.n), delta: `${due.c} open bills`, deltaKind: due.c ? 'bad' : 'good', barLabel: 'Open balance', barPct: due.n + collectedSum ? Math.round((due.n / (due.n + collectedSum)) * 100) : 0, barColor: 'coral', href: '/app/billing?status=open' },
    { label: 'Paid bills', value: paidCount, delta: `${totalCount} total`, deltaKind: 'good', barLabel: 'Collection completion', barPct: totalCount ? Math.round((paidCount / totalCount) * 100) : 100, barColor: 'lime' }
  ];
  res.send(staffPage(req, {
    title: t('Billing'),
    body: html`${pageHead(t('Billing'), 'Make bills and record how patients paid.', req.staff.can('settings') ? html`<a class="btn" href="/app/billing/fees">Fee schedule</a>` : '')}${billingSubNav(req)}
      ${kpiStrip(billKpis)}
      <div class="row between" style="margin:18px 0 14px;align-items:center"><nav class="tabs" style="margin:0" aria-label="Filter">${tab('all', 'All')}${tab('open', 'Open')}${tab('paid', 'Paid')}${tab('void', 'Void')}</nav>
        <a class="btn primary" href="/app/billing?new=1#new-bill">${icon('plus')} New bill</a></div>
      ${req.query.new ? html`<section id="new-bill" class="panel stack" style="margin-bottom:20px"><div class="b-card-head"><h3>New bill</h3><a class="b-pill-link" href="/app/billing">Close</a></div>${newBillForm(req, null, servicesOf(clinic.id))}</section>`
        : html`<details id="new-bill" class="panel" style="margin-bottom:18px"><summary>${icon('plus')} New bill</summary><div style="margin-top:14px">${newBillForm(req, null, servicesOf(clinic.id))}</div></details>`}
      ${invoiceTable(rows)}`
  }));
});
router.get('/billing/fees', guard('settings'), (req, res) => {
  const fees = B.listFeeSchedule(req.staff.clinic.id);
  res.send(staffPage(req, {
    title: 'Fee schedule',
    body: html`${pageHead('Fee schedule', 'Clinic-specific consultation and treatment prices used as defaults when billing.', html`<a class="btn" href="/app/billing">Back to Billing</a>`)}${billingSubNav(req)}
      <form method="post" action="/app/billing/fees" class="panel stack" style="margin-bottom:16px">
        <div class="form-grid">
          <div class="field"><label for="ft">Type</label><select id="ft" name="itemType">${Object.entries(B.FEE_TYPES).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
          <div class="field"><label for="fn">Name</label><input id="fn" name="name" required placeholder="Root canal treatment"></div>
          <div class="field"><label for="fa">Default fee (₹)</label><input id="fa" name="defaultAmount" type="number" min="0" required></div>
        </div>
        <div><button class="btn primary" type="submit">Add to fee schedule</button></div>
      </form>
      ${fees.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Type</th><th>Item</th><th class="right">Default fee</th><th></th></tr></thead><tbody>
        ${fees.map((f) => html`<tr><td>${B.FEE_TYPES[f.item_type] || f.item_type}</td><td><strong>${f.name}</strong></td><td class="right num">${rupees(f.default_amount)}</td><td class="actions"><form method="post" action="/app/billing/fees/${f.id}/remove"><button class="btn sm quiet" type="submit">Remove</button></form></td></tr>`)}
      </tbody></table></div>` : empty('No fee schedule items yet', 'Add consultation and treatment fees above.')}`
  }));
});
router.post('/billing/fees', guard('settings'), (req, res) => {
  B.addFeeItem(req.staff.clinic, req.body, by(req));
  res.flash('Fee item added.');
  res.redirect('/app/billing/fees');
});
router.post('/billing/fees/:id/remove', guard('settings'), (req, res) => {
  B.removeFeeItem(req.staff.clinic, req.params.id, by(req));
  res.flash('Fee item removed.');
  res.redirect('/app/billing/fees');
});
router.post('/billing', guard('billing'), (req, res) => {
  const p = loadPatient(req, req.body.patientId);
  const list = (k) => [].concat(req.body[k] ?? []);
  const items = list('description').map((d, i) => ({
    description: d,
    toothCode: list('toothCode')[i] || '',
    toothTreatmentId: list('toothTreatmentId')[i] || '',
    qty: list('qty')[i],
    unitPrice: list('unitPrice')[i] || 0
  }));
  const inv = B.createInvoice(req.staff.clinic, p, {
    items, discount: req.body.discount, discountReason: req.body.discountReason, tax: req.body.tax, dentistId: req.body.dentistId, note: req.body.note
  }, req.staff.user.id, by(req));
  res.flash(`${inv.number} created.`);
  res.redirect(`/app/billing/${inv.id}`);
});

const loadInvoice = (req) => { const i = B.getInvoice(req.staff.clinic.id, req.params.id); if (!i) throw new D.UserError('Bill not found.', 404); return i; };
export function invoicePdf(clinic, i) {
  const kvHead = [['Patient', i.pname], ['Date', showDateYear(i.created_at)]];
  if (i.dentist_name) kvHead.push(['Dentist', [i.dentist_name, i.dentist_reg && `Reg. ${i.dentist_reg}`].filter(Boolean).join(' · ')]);
  if (clinic.gst_number) kvHead.push(['GSTIN', clinic.gst_number]);
  const kvTot = [['Subtotal', rupees(i.subtotal)], ['Discount', rupees(i.discount)]];
  if (i.tax > 0) kvTot.push(['GST / Tax', rupees(i.tax)]);
  kvTot.push(['Total', rupees(i.total)], ['Paid', rupees(i.paid)], ['Balance', rupees(i.status === 'void' ? 0 : i.total - i.paid)]);
  return renderPdf({ clinic, title: `Bill ${i.number}${i.status === 'void' ? ' (VOID)' : ''}`, subtitle: clinic.reg_number ? `Clinic Reg. ${clinic.reg_number}` : '', blocks: [
    { kv: kvHead },
    { table: { head: ['Item', 'Qty', 'Price', 'Amount'], widths: [0.52, 0.1, 0.18, 0.2], rows: i.items.map((l) => [l.tooth_code ? `${l.description} [Tooth ${l.tooth_code}]` : l.description, l.qty, rupees(l.unit_price), rupees(l.amount)]) } },
    { kv: kvTot },
    ...(i.payments.length ? [{ h: 'Payments' }, { list: i.payments.map((y) => `${showDateTime(y.created_at)}: ${rupees(y.amount)} by ${B.METHODS[y.method]}${y.receipt_number ? ` (${y.receipt_number})` : ''}`) }] : []),
    ...(i.note ? [{ p: i.note }] : [])] });
}

router.get('/billing/:id', guard('billing'), (req, res) => {
  const i = loadInvoice(req);
  const due = i.total - i.paid;
  res.send(staffPage(req, {
    title: i.number,
    body: html`${pageHead(i.number, html`<a href="/app/patients/${i.patient_id}?tab=billing">${i.pname}</a> · ${showDateYear(i.created_at)}${i.dentist_name ? ` · Dr. ${i.dentist_name}` : ''}`, html`${statusChip(i.status)}<a class="btn" href="/app/billing/${i.id}/pdf" target="_blank" rel="noopener">Print bill</a>`)}
      <div class="role-split">
        <div class="stack">
          <div class="tablewrap"><table><thead><tr><th>Item</th><th class="right">Qty</th><th class="right">Price</th><th class="right">Amount</th></tr></thead><tbody>${i.items.map((l) => html`<tr><td>${l.description}${l.tooth_code ? html` <span class="chip">Tooth ${l.tooth_code}</span>` : ''}</td><td class="right num">${l.qty}</td><td class="right num">${rupees(l.unit_price)}</td><td class="right num">${rupees(l.amount)}</td></tr>`)}</tbody></table></div>
          ${i.payments.length ? html`<section class="section" style="margin-top:8px"><header><h2>Payments</h2></header><ul class="list">${i.payments.map((y) => html`<li><span>${showDateTime(y.created_at)} · ${B.METHODS[y.method]}${y.receipt_number ? html` · <span class="mono">${y.receipt_number}</span>` : ''}</span><strong class="num">${rupees(y.amount)}</strong></li>`)}</ul></section>` : ''}
        </div>
        <aside class="stack">
          <div class="panel stack">
            <dl class="kv totals" style="margin:0"><dt>Subtotal</dt><dd>${rupees(i.subtotal)}</dd><dt>Discount${i.discount_reason ? ` (${i.discount_reason})` : ''}</dt><dd>${rupees(i.discount)}</dd>${i.tax > 0 ? html`<dt>GST / Tax</dt><dd>${rupees(i.tax)}</dd>` : ''}<dt><strong>Total</strong></dt><dd><strong>${rupees(i.total)}</strong></dd><dt>Paid</dt><dd>${rupees(i.paid)}</dd><dt>Balance</dt><dd>${rupees(i.status === 'void' ? 0 : due)}</dd></dl>
            ${i.note ? html`<p class="muted small">${i.note}</p>` : ''}${i.void_reason ? html`<div class="callout">Voided: ${i.void_reason}</div>` : ''}
          </div>
          ${i.status === 'open' ? html`<form method="post" action="/app/billing/${i.id}/pay" class="panel stack"><h3>Record payment</h3><div class="form-grid"><div class="field"><label for="amt">Amount received (₹)</label><input id="amt" name="amount" type="number" min="1" max="${due}" value="${due}" required></div><div class="field"><label for="mth">Paid by</label><select id="mth" name="method">${Object.entries(B.METHODS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div></div><div><button class="btn primary" type="submit">Record payment</button></div></form>` : ''}
          <div class="row">${i.status !== 'void' && i.paid === 0 && req.staff.can('finance') ? html`<details><summary class="btn sm quiet">Void this bill</summary><form method="post" action="/app/billing/${i.id}/void" class="panel stack" style="margin-top:8px"><div class="field"><label for="vr">Reason</label><input id="vr" name="reason" required minlength="5"></div><button class="btn sm" type="submit">Void bill</button></form></details>` : ''}${req.staff.can('delete') ? deleteControl(req, 'invoice', i.id, `bill ${i.number} and its payments`) : ''}</div>
        </aside>
      </div>`
  }));
});
router.get('/billing/:id/pdf', guard('billing'), async (req, res) => {
  const i = loadInvoice(req);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${i.number}.pdf"`, 'Cache-Control': 'private, no-store' }).end(await invoicePdf(req.staff.clinic, i));
});
router.post('/billing/:id/pay', guard('billing'), (req, res) => { B.addPayment(req.staff.clinic, req.params.id, req.body, req.staff.user.id, by(req)); res.flash('Payment recorded.'); res.redirect(`/app/billing/${req.params.id}`); });
router.post('/billing/:id/void', guard('finance'), (req, res) => { B.voidInvoice(req.staff.clinic, req.params.id, req.body.reason, by(req)); res.flash('Bill voided.'); res.redirect(`/app/billing/${req.params.id}`); });

/* ---------- income and expenses ---------- */
const monthOf = (req) => (/^20\d{2}-(0[1-9]|1[0-2])$/.test(req.query.month || '') ? req.query.month : localDate().slice(0, 7));
router.get('/finance', guard('finance'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const month = monthOf(req);
  const f = B.finance(clinic.id, month);
  const rows = db.all('SELECT * FROM expenses WHERE clinic_id = ? AND substr(spent_on,1,7) = ? ORDER BY spent_on DESC', clinic.id, month);
  const shift = (n) => addMonthsDate(`${month}-01`, n).slice(0, 7);
  const trend = [-5, -4, -3, -2, -1, 0].map((n) => B.finance(clinic.id, shift(n)));
  const max = Math.max(1, ...trend.flatMap((x) => [x.income, x.expenses]));
  res.send(staffPage(req, {
    title: t('Income and expenses'),
    body: html`${pageHead(t('Income and expenses'), `${showLocalDate(`${month}-01`).replace(/^\d+ /, '')} · money actually received and spent`, html`<a class="btn" href="/app/finance?month=${shift(-1)}">Previous</a><a class="btn" href="/app/finance?month=${shift(1)}">Next</a><a class="btn" href="/app/finance.csv?month=${month}">Export CSV</a>`)}${billingSubNav(req)}
      ${kpiStrip([
        { label: 'Received', value: rupees(f.income), delta: 'Payments recorded', deltaKind: 'good', barLabel: 'Inflow', barPct: f.income + f.expenses ? Math.round((f.income / (f.income + f.expenses)) * 100) : 100, barColor: 'mint' },
        { label: 'Spent', value: rupees(f.expenses), delta: `${rows.length} expenses`, barLabel: 'Expense ratio', barPct: f.income + f.expenses ? Math.round((f.expenses / (f.income + f.expenses)) * 100) : 0, barColor: 'lime' },
        { label: 'Profit', value: rupees(f.profit), delta: 'Received minus spent', deltaKind: f.profit < 0 ? 'bad' : 'good', barLabel: 'Margin', barPct: f.income ? Math.max(0, Math.round((f.profit / f.income) * 100)) : 0, barColor: f.profit < 0 ? 'coral' : 'mint' },
        { label: 'To collect', value: rupees(f.outstanding), delta: 'All open bills', deltaKind: f.outstanding ? 'bad' : 'good', barLabel: 'Open receivables', barPct: f.outstanding ? 35 : 0, barColor: 'sky', href: '/app/billing?status=open' }
      ])}
      <section class="section"><header><h2>Last six months</h2><span class="small muted"><span class="key in"></span> received <span class="key out"></span> spent</span></header>
        <div class="bars">${trend.map((x) => html`<div class="bar-row"><span class="mono">${x.month}</span><div class="pair" aria-label="${x.month}: received ${rupees(x.income)}, spent ${rupees(x.expenses)}"><div class="mini"><i class="in" style="width:${(x.income / max) * 100}%"></i><span>${rupees(x.income)}</span></div><div class="mini"><i class="out" style="width:${(x.expenses / max) * 100}%"></i><span>${rupees(x.expenses)}</span></div></div></div>`)}</div></section>
      <section class="section"><header><h2>Expenses</h2></header>
        <form method="post" action="/app/finance/expenses" class="panel stack" style="margin-bottom:12px"><div class="form-grid"><div class="field"><label for="ed">Date</label><input id="ed" name="date" type="date" max="${localDate()}" value="${localDate()}" required></div><div class="field"><label for="ec">Category</label><select id="ec" name="category">${B.EXPENSE_CATEGORIES.map((c) => html`<option>${c}</option>`)}</select></div><div class="field"><label for="ea">Amount (₹)</label><input id="ea" name="amount" type="number" min="1" required></div><div class="field"><label for="ee">Details <span class="opt">optional</span></label><input id="ee" name="description"></div></div><div><button class="btn primary" type="submit">Add expense</button></div></form>
        ${rows.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Date</th><th>Category</th><th>Details</th><th class="right">Amount</th><th></th></tr></thead><tbody>${rows.map((e) => html`<tr><td data-th="Date">${showLocalDate(e.spent_on)}</td><td data-th="Category">${e.category}</td><td data-th="Details">${e.description || ''}</td><td class="right num" data-th="Amount">${rupees(e.amount)}</td><td class="actions">${deleteControl(req, 'expense', e.id, 'this expense')}</td></tr>`)}</tbody></table></div>` : empty('No expenses this month', '')}
        <p class="hint">A wrong entry can be removed by the clinic admin.</p></section>`
  }));
});
router.post('/finance/expenses', guard('finance'), (req, res) => { B.addExpense(req.staff.clinic, req.body, req.staff.user.id, by(req)); res.flash('Expense added.'); res.redirect(`/app/finance?month=${String(req.body.date).slice(0, 7)}`); });
router.get('/finance.csv', guard('finance'), (req, res) => {
  const { clinic } = req.staff; const month = monthOf(req);
  const pay = db.all("SELECT y.created_at, y.amount, y.method, i.number FROM payments y JOIN invoices i ON i.id = y.invoice_id WHERE y.clinic_id = ? AND substr(datetime(y.created_at, '+330 minutes'),1,7) = ? AND i.status != 'void' ORDER BY y.created_at", clinic.id, month);
  const exp = db.all('SELECT * FROM expenses WHERE clinic_id = ? AND substr(spent_on,1,7) = ? ORDER BY spent_on', clinic.id, month);
  audit({ clinicId: clinic.id, ...actor(req), action: 'finance.export', meta: { month } });
  res.type('text/csv').set('Content-Disposition', `attachment; filename="finance-${month}.csv"`).send(toCsv([['date', 'type', 'reference', 'amount_inr'],
    ...pay.map((y) => [y.created_at.slice(0, 10), `received (${y.method})`, y.number, y.amount]), ...exp.map((e) => [e.spent_on, `spent (${e.category})`, e.description || '', -e.amount])]));
});
