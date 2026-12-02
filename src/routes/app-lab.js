/** Lab queue and order pages. The lab sees only what is printed on an order. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, chip, statusChip, icon } from '../views/layout.js';
import { confirmForm, deleteControl } from '../views/components.js';
import { showDateTime, showDateYear } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { signFileLink } from '../lib/auth.js';
import * as Lab from '../services/lab.js';
import { Router, by, upload, uploadedFile, headerText } from './util.js';

export const router = Router();
const age = (dob) => (dob ? `${Math.floor((Date.now() - Date.parse(dob)) / (365.25 * 86400e3))} yrs` : 'age not recorded');
const urgency = (o, t = (x) => x) => (o.urgency === 'urgent' ? chip(t('Urgent'), 'alert') : chip(t('Routine')));
const DELIVERY = { sent: ['Sent to patient', 'ok'], print: ['Ready to print / hand over', 'warn'], handed_over: ['Handed over', 'ok'] };
const deliveryChip = (d) => (d ? chip(...DELIVERY[d]) : '');

function board(req, orders, done) {
  const t = req.t;
  return orders.length ? html`<div class="lab-grid">${orders.map((o) => html`<article class="panel lab-card ${o.urgency === 'urgent' && !done ? 'urgent' : ''}">
    <div class="row between"><a class="name mono" href="/app/lab/${o.id}">${o.order_code}</a><span class="row" style="gap:6px">${urgency(o, t)}${statusChip(o.status, t)}</span></div>
    <div class="lab-ident"><strong>${o.pname}</strong> <span class="mono small">${o.patient_id}</span> · ${age(o.dob)}</div>
    <div class="why">${o.test_type}${o.tooth_code ? ` · tooth ${o.tooth_code}` : ''}</div>
    <div class="row between" style="margin-top:auto;padding-top:8px"><span class="small muted">by ${o.dname} · ${showDateTime(done ? o.completed_at : o.created_at)}</span><a class="btn sm ${done ? '' : 'primary'}" href="/app/lab/${o.id}">${done ? t('Open') : t('Work on it')}</a></div>
    ${o.delivery ? html`<div style="margin-top:6px">${deliveryChip(o.delivery)}</div>` : ''}</article>`)}</div>`
    : empty(done ? 'No completed orders yet' : 'No open orders', done ? '' : 'New orders from dentists appear here.');
}

router.get('/lab', guard('lab_view'), (req, res) => {
  const { clinic, prefs } = req.staff; const t = req.t;
  const open = Lab.listOrders(clinic.id, ['requested', 'in_progress', 'rejected']);
  res.send(staffPage(req, {
    title: t('Lab queue'),
    body: html`${pageHead(t('Lab queue'), 'Urgent orders come first. Check the order ID and patient name on every sample.', html`<a class="btn" href="/app/lab/done">${t('Completed')}</a>`)}
      <div data-refresh="30" data-alert-count="${open.filter((o) => o.urgency === 'urgent' && o.status === 'requested').length}" data-alert-key="lab" data-sound="${prefs.urgentSound ? '1' : '0'}">${board(req, open, false)}</div>`
  }));
});
router.get('/lab/done', guard('lab_view'), (req, res) => {
  const t = req.t;
  res.send(staffPage(req, { title: t('Completed'), body: html`${pageHead(t('Completed'), 'Published results.', html`<a class="btn" href="/app/lab">${t('Lab queue')}</a>`)}${board(req, Lab.listOrders(req.staff.clinic.id, ['completed']), true)}` }));
});

const loadOrder = (req) => { const o = Lab.getOrder(req.staff.clinic.id, req.params.id); if (!o) throw new D.UserError('Order not found.', 404); return o; };

router.get('/lab/:id', guard('lab_view'), (req, res) => {
  const { clinic, can } = req.staff;
  const o = loadOrder(req);
  audit({ clinicId: clinic.id, ...actor(req), action: 'lab.view', entity: 'lab_order', entityId: o.id });
  const files = db.all('SELECT * FROM documents WHERE lab_order_id = ? AND clinic_id = ? ORDER BY created_at', o.id, clinic.id);
  const open = ['requested', 'in_progress'].includes(o.status);
  res.send(staffPage(req, {
    title: o.order_code,
    body: html`${pageHead(o.order_code, o.test_type, html`${urgency(o)} ${statusChip(o.status)} ${deliveryChip(o.delivery)}`)}
      <div class="lab-detail-grid">
        <div class="stack">
          <div class="panel ident"><div class="lab-ident big"><strong>${o.pname}</strong><span class="mono">${o.patient_id}</span></div>
            <dl class="kv"><dt>Age</dt><dd>${age(o.dob)}</dd><dt>Phone</dt><dd class="mono">${o.phone}</dd><dt>Tooth</dt><dd>${o.tooth_code || 'Not specified'}</dd><dt>Requested by</dt><dd>${o.dname}</dd><dt>Ordered</dt><dd>${showDateTime(o.created_at)}</dd><dt>Instructions</dt><dd class="pre">${o.instructions || 'None'}</dd></dl>
            ${can('patients') ? html`<p><a href="/app/patients/${o.patient_id}?tab=lab">Open patient record</a></p>` : ''}</div>
          ${o.status === 'rejected' ? html`<div class="callout"><strong>Re-collect needed.</strong> ${o.reject_reason}</div>` : ''}
          ${files.length ? html`<section class="section" style="margin-top:0"><header><h2>Files</h2></header><ul class="list">${files.map((d) => html`<li><span>${d.title}<br><span class="small muted">${showDateTime(d.created_at)}</span></span><a class="btn sm" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">View / print</a></li>`)}</ul></section>` : ''}
        </div>
        <div class="stack">
          ${o.result_summary ? html`<section class="section" style="margin-top:0"><header><h2>Findings</h2><span class="small muted">${o.cname || ''} · ${showDateTime(o.completed_at)}</span></header><p class="pre panel">${o.result_summary}</p></section>` : ''}
          ${can('lab_process') ? html`
            ${o.status === 'requested' || o.status === 'rejected' ? html`<form method="post" action="/app/lab/${o.id}/start"><button class="btn primary" type="submit">${o.status === 'rejected' ? 'Sample re-collected, start' : 'Start work'}</button></form>` : ''}
            ${o.status === 'in_progress' ? html`<section class="section" style="margin-top:0"><header><h2>Result</h2></header>
              <form data-upload="/app/lab/${o.id}/files" class="panel stack" style="margin-bottom:12px"><div class="form-grid"><div class="field"><label for="lf">Scan or machine report <span class="opt">optional</span></label><input id="lf" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></div><div class="field"><label for="lt">File label</label><input id="lt" name="title" value="Scan" required></div></div><div><button class="btn" type="submit">Attach file</button> <span class="small muted" data-upload-status role="status"></span></div></form>
              <form method="post" action="/app/lab/${o.id}/complete" class="panel stack" data-confirm="Publish this result for ${o.pname}? It goes to the dentist and the patient."><div class="field"><label for="rs">Findings and measurements</label><textarea id="rs" name="summary" rows="8" required></textarea></div><div><button class="btn primary" type="submit">Complete and publish result</button></div></form></section>` : ''}
            ${open ? html`<details><summary class="btn sm quiet">Sample needs to be collected again</summary><form method="post" action="/app/lab/${o.id}/reject" class="panel stack" style="margin-top:8px"><div class="field"><label for="rr">Reason</label><input id="rr" name="reason" required minlength="3"></div><button class="btn sm" type="submit">Mark as re-collect</button></form></details>` : ''}` : ''}
          <div class="row">${o.delivery === 'print' && can('consent_handle') ? confirmForm(`/app/lab/${o.id}/handover`, 'Mark handed to patient', 'Confirm the printed report was given to the patient.', 'sm') : ''}${deleteControl(req, 'lab_order', o.id, `order ${o.order_code}`)}</div>
        </div>
      </div>`
  }));
});
router.post('/lab/:id/start', guard('lab_process'), (req, res) => { Lab.startOrder(req.staff.clinic, req.params.id, by(req)); res.redirect(`/app/lab/${req.params.id}`); });
router.post('/lab/:id/reject', guard('lab_process'), (req, res) => { Lab.rejectOrder(req.staff.clinic, req.params.id, req.body.reason, by(req)); res.flash('Marked for re-collection. The dentist will see it.'); res.redirect(`/app/lab/${req.params.id}`); });
router.post('/lab/:id/files', guard('lab_process'), upload, (req, res) => { Lab.attachFile(req.staff.clinic, req.params.id, uploadedFile(req), headerText(req, 'x-title', 'attachment'), req.staff.user.id, by(req)); res.json({ ok: true }); });
router.post('/lab/:id/complete', guard('lab_process'), async (req, res) => {
  const { delivery } = await Lab.completeOrder(req.staff.clinic, req.params.id, req.body.summary, req.staff.user, by(req));
  res.flash(delivery === 'sent' ? 'Published. The patient was sent a WhatsApp message.' : 'Published. Reception has it as ready to print or hand over.');
  res.redirect(`/app/lab/${req.params.id}`);
});
router.post('/lab/:id/handover', guard('consent_handle'), (req, res) => { Lab.markHandedOver(req.staff.clinic, req.params.id, by(req)); res.flash('Marked as handed over.'); res.redirect(`/app/lab/${req.params.id}`); });
