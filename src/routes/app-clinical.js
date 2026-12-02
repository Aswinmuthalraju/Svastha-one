/** Records, tooth chart, lab orders and consent forms. Writing needs a dentist; reading is wider. */
import QRCode from 'qrcode';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { guard } from '../middleware.js';
import { staffPage, authPage, pageHead, empty, chip, statusChip, icon } from '../views/layout.js';
import { confirmForm, deleteControl } from '../views/components.js';
import { signingForm } from '../views/consent-sign.js';
import { showDateTime, showDateYear, nowIso } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { id } from '../lib/ids.js';
import { signFileLink } from '../lib/auth.js';
import { saveFile, sniff } from '../lib/files.js';
import { renderPdf } from '../lib/pdf.js';
import { LANGS } from '../lib/templates.js';
import { tamilAvailable } from '../lib/i18n.js';
import { sendTemplate } from '../lib/whatsapp/index.js';
import * as Teeth from '../services/teeth.js';
import * as Lab from '../services/lab.js';
import * as Consent from '../services/consent.js';
import * as Rx from '../services/prescriptions.js';
import * as Billing from '../services/billing.js';
import { odontogramWidget } from '../views/odontogram.js';
import { Router, by, back, loadPatient, upload, uploadedFile, headerText, text } from './util.js';

export const router = Router();
const KIND = { prescription: 'Prescription', report: 'Report', note: 'Note', xray: 'X-ray', lab: 'Lab', consent: 'Consent' };
const openLink = (d) => (d.path ? html`<a class="btn sm" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">Open</a>` : '');
const readOnly = (what) => html`<div class="callout info">${what}</div>`;

/* ================= records ================= */
export function recordsTab(req, p, mode = 'notes') {
  const { clinic, can, membership } = req.staff;
  const rxList = Rx.listPrescriptions(clinic.id, p.id);
  const rxMain = rxList.filter((r) => !r.addendum_of);
  const rxAddenda = rxList.filter((r) => r.addendum_of);
  const docs = db.all('SELECT d.*, u.name AS author FROM documents d LEFT JOIN users u ON u.id = d.created_by WHERE d.patient_id = ? AND d.clinic_id = ? ORDER BY d.created_at DESC', p.id, clinic.id);
  const addenda = docs.filter((d) => d.addendum_of);
  const main = docs.filter((d) => !d.addendum_of);

  const rxCard = (r) => html`<article class="panel record">
    <div class="row between"><div><strong>${r.prescription_number}</strong> ${chip('Prescription', 'accent')} ${r.status === 'amended' ? chip('Amended', 'warn') : ''}<div class="small muted">${showDateTime(r.created_at)} · ${r.dentist_name}${r.council_reg ? ` (Reg. ${r.council_reg})` : ''}${r.shared ? '' : ' · not shared'}</div></div>
      <span class="row"><a class="btn sm" href="/app/prescriptions/${r.id}/pdf" target="_blank" rel="noopener">Print PDF</a>${deleteControl(req, 'prescription', r.id, r.prescription_number)}</span></div>
    ${r.diagnosis ? html`<p class="small" style="margin-top:8px"><strong>Diagnosis:</strong> ${r.diagnosis}</p>` : ''}
    <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead><tbody>
      ${r.items.map((it) => html`<tr><td><strong>${it.medicine_name}</strong></td><td>${it.dose}</td><td>${it.frequency}</td><td>${it.duration}</td><td>${it.instructions || '–'}</td></tr>`)}
    </tbody></table></div>
    ${r.advice ? html`<p class="small" style="margin-top:8px"><strong>Advice:</strong> ${r.advice}</p>` : ''}
    ${rxAddenda.filter((a) => a.addendum_of === r.id).reverse().map((a) => html`<div class="addendum"><div class="small muted">Amendment ${a.prescription_number} · ${showDateTime(a.created_at)} · ${a.dentist_name}</div>
      <ul class="small" style="margin:4px 0 0 16px">${a.items.map((it) => html`<li><strong>${it.medicine_name}</strong> ${it.dose}, ${it.frequency} for ${it.duration}${it.instructions ? ` (${it.instructions})` : ''}</li>`)}</ul>
      ${a.advice ? html`<p class="small muted">${a.advice}</p>` : ''}</div>`)}
    ${can('clinical') ? html`<details style="margin-top:8px"><summary class="btn sm quiet">Issue amendment</summary>
      <form method="post" action="/app/prescriptions/${r.id}/amend" class="stack" style="margin-top:8px">
        <div class="tablewrap"><table class="lines"><thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead><tbody>
          ${[0, 1, 2].map((i) => html`<tr><td><input name="medicine" aria-label="Medicine ${i + 1}" ${i === 0 ? raw('required') : ''}></td><td><input name="dose" aria-label="Dose ${i + 1}" placeholder="500 mg"></td><td><input name="frequency" aria-label="Frequency ${i + 1}" placeholder="1-0-1"></td><td><input name="duration" aria-label="Duration ${i + 1}" placeholder="5 days"></td><td><input name="instructions" aria-label="Instructions ${i + 1}" placeholder="After food"></td></tr>`)}
        </tbody></table></div>
        <div class="field"><label for="rxa-${r.id}">Advice / reason</label><input id="rxa-${r.id}" name="advice"></div>
        <div><button class="btn sm primary" type="submit">Issue amendment</button></div>
      </form></details>` : ''}
  </article>`;

  const item = (d) => html`<article class="panel record">
    <div class="row between"><div><strong>${d.title}</strong> ${chip(KIND[d.kind])}<div class="small muted">${showDateTime(d.created_at)}${d.author ? ` · ${d.author}` : ''}${d.shared ? '' : ' · not shared with the patient'}</div></div>
      <span class="row">${openLink(d)}${!d.path && d.body ? html`<a class="btn sm" href="/app/documents/${d.id}/pdf" target="_blank" rel="noopener">Print</a>` : ''}${deleteControl(req, 'document', d.id, 'this record')}</span></div>
    ${d.body ? html`<p class="pre">${d.body}</p>` : ''}
    ${addenda.filter((a) => a.addendum_of === d.id).reverse().map((a) => html`<div class="addendum"><div class="small muted">Correction · ${showDateTime(a.created_at)} · ${a.author || ''}</div><p class="pre">${a.body}</p>${deleteControl(req, 'document', a.id, 'this correction')}</div>`)}
    ${can('clinical') && d.body !== null && !d.path ? html`<details style="margin-top:8px"><summary class="btn sm quiet">Add correction</summary><form method="post" action="/app/documents/${d.id}/addendum" class="stack" style="margin-top:8px"><div class="field"><label for="ad-${d.id}">Correction or addendum</label><textarea id="ad-${d.id}" name="body" required></textarea><div class="hint">The original stays as written.</div></div><button class="btn sm primary" type="submit">Save correction</button></form></details>` : ''}
  </article>`;
  const readOnlyBox = html`<div style="margin-bottom:16px">${readOnly('Records are added by the clinic\'s dentist. You can open and print them for the patient.')}</div>`;
  if (mode === 'rx') {
    return html`${can('clinical') ? html`<div class="stack" style="margin-bottom:20px">
        <details class="panel"><summary>${icon('plus')} Issue prescription</summary>
          <form method="post" action="/app/patients/${p.id}/prescriptions" class="stack" style="margin-top:12px">
            <div class="field"><label for="rxd">Diagnosis / indication <span class="opt">optional</span></label><input id="rxd" name="diagnosis" placeholder="Acute pulpitis, tooth 36"></div>
            <div class="tablewrap"><table class="lines"><thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead><tbody>
              ${[0, 1, 2, 3, 4].map((i) => html`<tr><td><input name="medicine" aria-label="Medicine ${i + 1}" placeholder="${i === 0 ? 'Amoxicillin' : i === 1 ? 'Ibuprofen' : ''}" ${i === 0 ? raw('required') : ''}></td><td><input name="dose" aria-label="Dose ${i + 1}" placeholder="500 mg"></td><td><input name="frequency" aria-label="Frequency ${i + 1}" placeholder="1-0-1"></td><td><input name="duration" aria-label="Duration ${i + 1}" placeholder="5 days"></td><td><input name="instructions" aria-label="Instructions ${i + 1}" placeholder="After food"></td></tr>`)}
            </tbody></table></div>
            <div class="field"><label for="rxadv">Advice <span class="opt">optional</span></label><textarea id="rxadv" name="advice" rows="2">${membership.postop_note || ''}</textarea></div>
            <label class="check"><input type="checkbox" name="shared" value="1" checked> <span>Send to the patient portal</span></label>
            ${p.opt_in ? html`<label class="check"><input type="checkbox" name="notify" value="1"> <span>Notify patient on WhatsApp (secure portal link only)</span></label>` : ''}
            <div><button class="btn primary" type="submit">Issue prescription</button></div></form></details>
      </div>` : readOnlyBox}
    ${rxMain.length ? html`<div class="stack">${rxMain.map(rxCard)}</div>` : empty('No prescriptions yet', can('clinical') ? 'Use Issue prescription above to write one.' : 'Prescriptions issued by the dentist appear here.')}`;
  }
  return html`${can('clinical') ? html`
      <div class="stack" style="margin-bottom:20px">
        <div class="two-col">
        <details class="panel"><summary>${icon('plus')} Add clinical note or report</summary>
          <form method="post" action="/app/patients/${p.id}/documents" class="stack" style="margin-top:12px">
            <div class="field"><label for="dk">Type</label><select id="dk" name="kind"><option value="note">Clinical note</option><option value="report">Report</option><option value="prescription">Free-text prescription</option></select></div>
            <div class="field"><label for="dt">Title</label><input id="dt" name="title" required placeholder="Consultation note"></div>
            <div class="field"><label for="db">Details</label><textarea id="db" name="body" rows="5" required>${membership.postop_note || ''}</textarea></div>
            <label class="check"><input type="checkbox" name="shared" value="1" checked> <span>Show in the patient's app</span></label>
            <div><button class="btn primary" type="submit">Save</button></div></form></details>
        <details class="panel"><summary>${icon('upload')} Upload X-ray or file</summary>
          <form class="stack" style="margin-top:12px" data-upload="/app/patients/${p.id}/documents/upload">
            <div class="field"><label for="uf">File <span class="opt">PDF, JPG, PNG or WebP, up to 10 MB</span></label><input id="uf" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></div>
            <div class="field"><label for="ut">Title</label><input id="ut" name="title" required placeholder="OPG X-ray"></div>
            <div class="field"><label for="uk">Type</label><select id="uk" name="kind"><option value="xray">X-ray</option><option value="report">Report</option><option value="prescription">Prescription</option></select></div>
            <label class="check"><input type="checkbox" name="shared" checked> <span>Show in the patient's app</span></label>
            <div><button class="btn primary" type="submit">Upload</button> <span class="small muted" data-upload-status role="status"></span></div></form></details></div>
      </div>` : readOnlyBox}
    ${main.length ? html`<div class="stack">${main.map(item)}</div>` : empty('No notes yet', 'Clinical notes, X-rays and reports appear here.')}`;
}

router.post('/patients/:id/documents', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  const kind = ['prescription', 'report', 'note'].includes(req.body.kind) ? req.body.kind : 'note';
  const title = text(req.body.title);
  const body = text(req.body.body, 8000);
  if (!title || !body) throw new D.UserError('Add a title and details.');
  const did = id('doc_');
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, body, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)', did, req.staff.clinic.id, p.id, kind, title, body, req.body.shared ? 1 : 0, req.staff.user.id, nowIso());
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.create', entity: 'document', entityId: did });
  res.flash('Saved.');
  res.redirect(`/app/patients/${p.id}?tab=records`);
});
router.post('/documents/:id/addendum', guard('clinical'), (req, res) => {
  const { clinic, user } = req.staff;
  const d = db.get('SELECT * FROM documents WHERE id = ? AND clinic_id = ? AND path IS NULL AND addendum_of IS NULL', req.params.id, clinic.id);
  if (!d) throw new D.UserError('Record not found.', 404);
  const body = text(req.body.body, 4000);
  if (!body) throw new D.UserError('Write the correction.');
  const did = id('doc_');
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, body, shared, created_by, created_at, addendum_of) VALUES (?,?,?,?,?,?,?,?,?,?)', did, clinic.id, d.patient_id, d.kind, `Correction: ${d.title}`.slice(0, 120), body, d.shared, user.id, nowIso(), d.id);
  audit({ clinicId: clinic.id, ...actor(req), action: 'document.addendum', entity: 'document', entityId: d.id });
  res.flash('Correction added. The original is unchanged.');
  res.redirect(`/app/patients/${d.patient_id}?tab=records`);
});

/** Printable prescription or note, signed with the author's own signature line, corrections included. */
export async function documentPdf(clinic, d) {
  const author = db.get('SELECT u.name, m.qualification, m.council_reg, m.signature_line FROM users u LEFT JOIN memberships m ON m.user_id = u.id AND m.clinic_id = ? WHERE u.id = ?', clinic.id, d.created_by);
  const patient = db.get('SELECT * FROM patients WHERE id = ?', d.patient_id);
  const corrections = db.all('SELECT * FROM documents WHERE addendum_of = ? ORDER BY created_at', d.id);
  const sign = author?.signature_line || [author?.name, author?.qualification, author?.council_reg && `Reg. No. ${author.council_reg}`].filter(Boolean).join(', ');
  return renderPdf({ clinic, title: d.title, blocks: [
    { kv: [['Patient', patient.name], ['Date', showDateYear(d.created_at)], ['Type', KIND[d.kind]]] }, { p: d.body || '' },
    ...corrections.flatMap((c) => [{ h: `Correction, ${showDateTime(c.created_at)}` }, { p: c.body }]),
    { lines: [sign || 'Dentist'] }] });
}
router.get('/documents/:id/pdf', guard('records_view'), async (req, res) => {
  const d = db.get('SELECT * FROM documents WHERE id = ? AND clinic_id = ? AND path IS NULL', req.params.id, req.staff.clinic.id);
  if (!d) throw new D.UserError('Record not found.', 404);
  const pdf = await documentPdf(req.staff.clinic, d);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.print', entity: 'document', entityId: d.id });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="record.pdf"', 'Cache-Control': 'private, no-store' }).end(pdf);
});
router.post('/patients/:id/documents/upload', guard('clinical'), upload, (req, res) => {
  const p = loadPatient(req);
  const buf = uploadedFile(req);
  const mime = sniff(buf);
  if (!mime) throw new D.UserError('Only PDF, JPG, PNG or WebP files are accepted.');
  const title = headerText(req, 'x-title', 'Document');
  const kind = ['xray', 'report', 'prescription'].includes(req.get('x-kind')) ? req.get('x-kind') : 'report';
  const did = id('doc_');
  const rel = saveFile(req.staff.clinic.id, buf, did);
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    did, req.staff.clinic.id, p.id, kind, title, mime, rel, buf.length, req.get('x-shared') === '0' ? 0 : 1, req.staff.user.id, nowIso());
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.upload', entity: 'document', entityId: did });
  res.json({ ok: true });
});

router.post('/patients/:id/prescriptions', guard('clinical'), async (req, res) => {
  const p = loadPatient(req);
  const list = (k) => [].concat(req.body[k] ?? []);
  const items = list('medicine').map((m, i) => ({
    medicine: m, dose: list('dose')[i], frequency: list('frequency')[i], duration: list('duration')[i], instructions: list('instructions')[i]
  }));
  const rx = Rx.createPrescription(req.staff.clinic, p, {
    diagnosis: req.body.diagnosis, advice: req.body.advice, items, shared: req.body.shared === '1'
  }, req.staff.user.id, by(req));
  if (req.body.notify === '1' && p.opt_in && rx.shared) {
    await sendTemplate({ clinic: req.staff.clinic, patient: p, template: 'booking_link', vars: { link: `${config.patientPortalUrl}/p/records` }, ref: { type: 'prescription', id: rx.id } });
  }
  res.flash(`Prescription ${rx.prescription_number} issued.`);
  res.redirect(`/app/patients/${p.id}?tab=rx`);
});

router.post('/prescriptions/:id/amend', guard('clinical'), (req, res) => {
  const orig = Rx.getPrescription(req.staff.clinic.id, req.params.id);
  if (!orig || orig.addendum_of) throw new D.UserError('Prescription not found.', 404);
  const p = loadPatient(req, orig.patient_id);
  const list = (k) => [].concat(req.body[k] ?? []);
  const items = list('medicine').map((m, i) => ({
    medicine: m, dose: list('dose')[i], frequency: list('frequency')[i], duration: list('duration')[i], instructions: list('instructions')[i]
  }));
  const rx = Rx.createPrescription(req.staff.clinic, p, {
    advice: req.body.advice, items, shared: !!orig.shared, addendumOf: orig.id
  }, req.staff.user.id, by(req));
  res.flash(`Amendment ${rx.prescription_number} issued.`);
  res.redirect(`/app/patients/${p.id}?tab=rx`);
});

router.get('/prescriptions/:id/pdf', guard('records_view'), async (req, res) => {
  const rx = Rx.getPrescription(req.staff.clinic.id, req.params.id);
  if (!rx) throw new D.UserError('Prescription not found.', 404);
  const pdf = await Rx.prescriptionPdf(req.staff.clinic, rx);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'prescription.print', entity: 'prescription', entityId: rx.id });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${rx.prescription_number}.pdf"`, 'Cache-Control': 'private, no-store' }).end(pdf);
});

/* ================= tooth chart ================= */
export function teethTab(req, p) {
  const { clinic, can } = req.staff;
  const primary = req.query.set === 'primary';
  const dentition = primary ? 'primary' : 'adult';
  const payload = Teeth.buildChartPayload(clinic.id, p.id, dentition, { forPatient: false });
  const rows = Teeth.history(clinic.id, p.id);
  const latest = Teeth.chart(rows);
  const picked = Teeth.isValidTooth(clinic.id, p.id, req.query.tooth) ? String(req.query.tooth) : null;
  const base = `/app/patients/${p.id}?tab=teeth${primary ? '&set=primary' : ''}`;
  const shown = picked ? rows.filter((r) => r.tooth_code === picked) : rows;
  const toothTxs = Teeth.listToothTreatments(clinic.id, p.id);
  const pickedTxs = picked ? toothTxs.filter((t) => t.tooth_code === picked) : toothTxs;
  const fees = Billing.listFeeSchedule(clinic.id).filter((f) => f.item_type === 'treatment');
  const arches = Teeth.ARCHES[dentition];

  return html`<div class="row between" style="margin-bottom:12px"><nav class="seg" aria-label="Dentition"><a href="/app/patients/${p.id}?tab=teeth" ${primary ? '' : raw('aria-current="page"')}">${req.t('Adult')} (32)</a><a href="/app/patients/${p.id}?tab=teeth&set=primary" ${primary ? raw('aria-current="page"') : ''}>${req.t('Primary')} (20)</a></nav><span class="small muted">3D Odontogram (FDI). Missing teeth appear as ghost outlines for planning.</span></div>
    ${odontogramWidget({ payload, picked, baseUrl: base, forPatient: false, t: req.t })}

    ${can('clinical') ? html`<details class="panel" style="margin-top:16px"><summary>${icon('plus')} Add an extra (supernumerary) tooth</summary>
      <form method="post" action="/app/patients/${p.id}/teeth/extra" class="form-grid" style="margin-top:12px;align-items:end">
        <input type="hidden" name="dentitionType" value="${dentition}">
        <div class="field"><label for="ea">Next to tooth</label><select id="ea" name="anchorTooth" required>${arches.flat().map((c) => html`<option value="${c}">${c}</option>`)}</select></div>
        <div class="field"><label for="ep">Position description</label><input id="ep" name="positionLabel" required placeholder="Between 11 and 21"></div>
        <div><button class="btn primary" type="submit">Add extra tooth</button></div>
      </form></details>` : ''}

    <div class="two-col" id="tooth" style="margin-top:20px">
      <section class="stack">
        <header class="label">${picked ? `Tooth ${picked}` : 'Update a tooth'}</header>
        ${!can('clinical') ? readOnly('Clinical actions require a Dentist profile. This chart is read-only for you.')
          : picked ? html`<form method="post" action="/app/patients/${p.id}/teeth" class="panel stack">
            <input type="hidden" name="tooth" value="${picked}"><input type="hidden" name="dentitionType" value="${dentition}">
            <div class="form-grid">
              <div class="field"><label for="tc">Condition</label><select id="tc" name="condition">${Object.entries(Teeth.CONDITIONS).map(([k, v]) => html`<option value="${k}" ${latest.get(picked)?.condition === k ? raw('selected') : ''}>${v}</option>`)}</select></div>
              <div class="field"><label for="ts">Severity <span class="opt">optional</span></label><select id="ts" name="severity"><option value="">–</option>${Object.entries(Teeth.SEVERITIES).map(([k, v]) => html`<option value="${k}" ${latest.get(picked)?.severity === k ? raw('selected') : ''}>${v}</option>`)}</select></div>
            </div>
            <div class="field"><label for="tnote">Clinical note <span class="opt">internal, optional</span></label><textarea id="tnote" name="notes" rows="2"></textarea></div>
            <div class="field"><label for="tpnote">Plain-language explanation for patient <span class="opt">shown in patient portal</span></label><textarea id="tpnote" name="patientNote" rows="2" placeholder="e.g. Small cavity on the chewing surface; needs a simple filling.">${latest.get(picked)?.patient_note || ''}</textarea></div>
            <button class="btn primary" type="submit">Record for tooth ${picked}</button>
          </form>
          <form method="post" action="/app/patients/${p.id}/teeth/treatment" class="panel stack">
            <input type="hidden" name="tooth" value="${picked}">
            <strong>Link treatment to tooth ${picked}</strong>
            <datalist id="txfees">${fees.map((f) => html`<option value="${f.name}"></option>`)}</datalist>
            <div class="form-grid">
              <div class="field"><label for="ttx">Treatment</label><input id="ttx" name="treatmentName" list="txfees" required placeholder="Composite filling"></div>
              <div class="field"><label for="tfee">Fee (₹)</label><input id="tfee" name="fee" type="number" min="0" value="0"></div>
              <div class="field"><label for="ttst">Status</label><select id="ttst" name="status">${Object.entries(Teeth.TX_STATUS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
            </div>
            <div><button class="btn" type="submit">Link treatment (feeds billing)</button></div>
          </form>` : empty('Choose a tooth', 'Tap a tooth on the 3D model or 2D chart to record its condition or link a treatment.')}
      </section>

      <section class="stack">
        <header class="label">${picked ? `Treatments & history for ${picked}` : 'Treatments & history'}</header>
        ${pickedTxs.length ? html`<ul class="list">${pickedTxs.map((tx) => html`<li><span><strong>Tooth ${tx.tooth_code}: ${tx.treatment_name}</strong> · ₹${tx.fee}<br><span class="small muted">${Teeth.TX_STATUS[tx.status]}${tx.invoice_id ? ' · Billed' : ' · Ready for billing'}</span></span>
          <span class="row">${can('clinical') && !tx.invoice_id ? html`<form method="post" action="/app/tooth-treatments/${tx.id}/status" class="row"><select name="status" aria-label="Status">${Object.entries(Teeth.TX_STATUS).map(([k, v]) => html`<option value="${k}" ${tx.status === k ? raw('selected') : ''}>${v}</option>`)}</select><button class="btn sm" type="submit">Save</button></form>` : ''}${deleteControl(req, 'tooth_treatment', tx.id, 'this linked treatment')}</span></li>`)}</ul>` : ''}
        ${shown.length ? html`<ul class="list">${shown.slice(0, 40).map((r) => html`<li><span><strong>${r.tooth_code}</strong> ${Teeth.CONDITIONS[r.condition]}${r.severity ? ` (${r.severity})` : ''}<br><span class="small muted">${showDateYear(r.recorded_at)} · ${r.by_name || ''}${r.notes ? ` · ${r.notes}` : ''}${r.patient_note ? ` · Patient: "${r.patient_note}"` : ''}</span></span>${deleteControl(req, 'tooth', r.id, 'this chart entry')}</li>`)}</ul>` : empty('No entries', '')}
      </section>
    </div>`;
}

router.post('/patients/:id/teeth', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  Teeth.record(req.staff.clinic, p.id, req.body, req.staff.user.id, by(req));
  res.flash(`Tooth ${req.body.tooth} updated.`);
  const set = req.body.dentitionType === 'primary' || Teeth.isPrimary(req.body.tooth) ? '&set=primary' : '';
  res.redirect(`/app/patients/${p.id}?tab=teeth${set}&tooth=${encodeURIComponent(req.body.tooth)}`);
});

router.post('/patients/:id/teeth/extra', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  const code = Teeth.addExtraTooth(req.staff.clinic, p.id, req.body, req.staff.user.id, by(req));
  res.flash(`Extra tooth ${code} added.`);
  const set = req.body.dentitionType === 'primary' ? '&set=primary' : '';
  res.redirect(`/app/patients/${p.id}?tab=teeth${set}&tooth=${encodeURIComponent(code)}`);
});

router.post('/patients/:id/teeth/treatment', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  Teeth.addToothTreatment(req.staff.clinic, p.id, req.body, req.staff.user.id, by(req));
  res.flash(`Treatment linked to tooth ${req.body.tooth}. It will appear as a suggested item in Billing.`);
  res.redirect(`/app/patients/${p.id}?tab=teeth&tooth=${encodeURIComponent(req.body.tooth)}`);
});

router.post('/tooth-treatments/:id/status', guard('clinical'), (req, res) => {
  Teeth.updateToothTreatmentStatus(req.staff.clinic, req.params.id, req.body.status, by(req));
  res.flash('Treatment status updated.');
  res.redirect(back(req, '/app/patients'));
});

/* ================= lab order from the record ================= */
export function labTab(req, p) {
  const { clinic, can } = req.staff;
  const orders = db.all('SELECT * FROM lab_orders WHERE clinic_id = ? AND patient_id = ? ORDER BY created_at DESC', clinic.id, p.id);
  const hasLab = db.get("SELECT 1 FROM memberships WHERE clinic_id = ? AND role = 'lab' AND active = 1", clinic.id);
  return html`${can('clinical') ? html`<details class="panel" style="margin-bottom:16px" ${orders.length ? '' : raw('open')}><summary>${icon('flask')} Send to lab</summary>
      ${hasLab ? '' : html`<p class="callout" style="margin-top:12px">This clinic has no lab account yet, so nobody can process orders. Add one in Team.</p>`}
      <form method="post" action="/app/patients/${p.id}/lab" class="stack" style="margin-top:12px">
        <p class="small muted">Order for <strong>${p.name}</strong> (${p.id}). The patient and your name are attached automatically.</p>
        <div class="form-grid"><div class="field"><label for="tt">Test or work</label><select id="tt" name="testType" required><option value="">Choose</option>${Lab.TEST_TYPES.map((x) => html`<option>${x}</option>`)}</select></div>
          <div class="field"><label for="tco">If other, describe</label><input id="tco" name="custom"></div>
          <div class="field"><label for="tth">Tooth (FDI) <span class="opt">optional</span></label><input id="tth" name="tooth" inputmode="numeric" maxlength="2" placeholder="36"></div>
          <div class="field"><label for="tur">Urgency</label><select id="tur" name="urgency"><option value="routine">Routine</option><option value="urgent">Urgent</option></select></div></div>
        <div class="field"><label for="tin">Clinical instructions <span class="opt">optional</span></label><textarea id="tin" name="instructions" rows="3"></textarea></div>
        <div><button class="btn primary" type="submit">Send to lab</button></div></form></details>` : ''}
    ${orders.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Order</th><th>Test</th><th>Status</th><th>Ordered</th><th></th></tr></thead><tbody>${orders.map((o) => html`<tr><td data-th="Order"><a class="name mono" href="/app/lab/${o.id}">${o.order_code}</a> ${o.urgency === 'urgent' ? chip('Urgent', 'alert') : ''}</td><td data-th="Test">${o.test_type}${o.tooth_code ? ` · tooth ${o.tooth_code}` : ''}</td><td data-th="Status">${statusChip(o.status)}</td><td data-th="Ordered">${showDateYear(o.created_at)}</td><td class="actions"><a class="btn sm" href="/app/lab/${o.id}">Open</a> ${deleteControl(req, 'lab_order', o.id, `order ${o.order_code}`)}</td></tr>`)}</tbody></table></div>` : empty('No lab orders', can('clinical') ? '' : 'Orders are sent by the dentist.')}`;
}
router.post('/patients/:id/lab', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  const o = Lab.createOrder(req.staff.clinic, p, req.staff.user.id, req.body, by(req));
  res.flash(`${o.order_code} sent to the lab.`);
  res.redirect(`/app/patients/${p.id}?tab=lab`);
});

/* ================= consent ================= */
const consentChip = (s) => { const [l, k] = Consent.CONSENT_STATUS[s]; return chip(l, k); };
export function consentTab(req, p) {
  const { clinic, can, membership } = req.staff;
  const forms = Consent.listForms(clinic.id, p.id);
  const pick = Consent.CONSENT_TEMPLATES[req.query.template] ? req.query.template : null;
  const lang = tamilAvailable() && (req.query.lang === 'ta' || (!req.query.lang && p.lang === 'ta')) ? 'ta' : 'en';
  const tpl = pick ? Consent.CONSENT_TEMPLATES[pick][lang] : null;
  const treatments = db.all("SELECT id, name FROM treatments WHERE clinic_id = ? AND patient_id = ? AND status = 'active'", clinic.id, p.id);
  const names = { rct: 'Root canal treatment', extraction: 'Tooth extraction', implant: 'Dental implant', crown: 'Crown and bridge', ortho: 'Orthodontic treatment', custom: 'Custom' };
  return html`${can('clinical') ? html`<section class="panel" id="new-consent" style="margin-bottom:16px"><h2>New treatment consent</h2>
      <form method="get" action="/app/patients/${p.id}#new-consent" class="row" style="margin-top:10px;align-items:flex-end"><input type="hidden" name="tab" value="consent">
        <div class="field"><label for="ctpl">Procedure</label><select id="ctpl" name="template">${Object.entries(names).map(([k, v]) => html`<option value="${k}" ${k === pick ? raw('selected') : ''}>${v}</option>`)}</select></div>
        <div class="field"><label for="cl">Language</label><select id="cl" name="lang"><option value="en" ${lang === 'en' ? raw('selected') : ''}>English</option>${tamilAvailable() ? html`<option value="ta" ${lang === 'ta' ? raw('selected') : ''}>${LANGS.ta}</option>` : ''}</select></div>
        <button class="btn" type="submit">Prepare form</button></form>
      ${pick ? html`<form method="post" action="/app/patients/${p.id}/consent" class="stack" style="margin-top:16px"><input type="hidden" name="template" value="${pick}"><input type="hidden" name="lang" value="${lang}">
        <div class="callout">Draft wording. Read it, change it to fit this patient, and explain it in person. ${membership.qualification ? '' : 'Your qualification is not recorded yet.'}</div>
        <div class="field"><label for="cti">Procedure name</label><input id="cti" name="title" value="${tpl.title}" required></div>
        <div class="field"><label for="cri">Risks</label><textarea id="cri" name="risks" rows="5" required>${tpl.risks}</textarea></div>
        <div class="field"><label for="cbe">Benefits</label><textarea id="cbe" name="benefits" rows="3" required>${tpl.benefits}</textarea></div>
        <div class="field"><label for="cal">Alternatives</label><textarea id="cal" name="alternatives" rows="3" required>${tpl.alternatives}</textarea></div>
        ${treatments.length ? html`<div class="field"><label for="ctr">Linked treatment <span class="opt">optional</span></label><select id="ctr" name="treatmentId"><option value="">None</option>${treatments.map((t) => html`<option value="${t.id}">${t.name}</option>`)}</select></div>` : ''}
        <div><button class="btn primary" type="submit">Create consent form</button></div></form>` : ''}</section>` : ''}
    ${forms.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Procedure</th><th>Status</th><th>Date</th><th></th></tr></thead><tbody>${forms.map((f) => html`<tr><td data-th="Procedure"><a class="name" href="/app/consent/${f.id}">${f.title}</a></td><td data-th="Status">${consentChip(f.status)}</td><td data-th="Date">${showDateYear(f.signed_at || f.created_at)}</td><td class="actions"><a class="btn sm" href="/app/consent/${f.id}">Open</a> ${deleteControl(req, 'consent', f.id, 'this consent form')}</td></tr>`)}</tbody></table></div>` : empty('No consent forms', can('clinical') ? 'Choose a procedure above.' : 'The dentist creates consent forms.')}`;
}
router.post('/patients/:id/consent', guard('clinical'), (req, res) => {
  const p = loadPatient(req);
  const f = Consent.createForm(req.staff.clinic, p, req.staff.user.id, req.body, by(req));
  res.flash('Consent form created. Collect the signature on screen or on paper.');
  res.redirect(`/app/consent/${f.id}`);
});

const loadForm = (req) => { const f = Consent.getForm(req.staff.clinic.id, req.params.id); if (!f) throw new D.UserError('Consent form not found.', 404); return f; };

async function formPage(req, res, f, link = null) {
  const { clinic, can } = req.staff;
  const doc = f.pdf_doc_id ? db.get('SELECT * FROM documents WHERE id = ?', f.pdf_doc_id) : null;
  const qr = link ? await QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : null;
  const w = Consent.CONSENT_WORDS[f.lang];
  res.send(staffPage(req, {
    title: f.title,
    body: html`${pageHead(f.title, html`<a href="/app/patients/${f.patient_id}?tab=consent">${f.pname}</a> · ${f.dname} · ${LANGS[f.lang]}`, consentChip(f.status))}
      ${f.status === 'pending' && can('consent_handle') ? html`${link ? html`<section class="panel qr" style="margin-bottom:16px"><div>${raw(qr)}</div><div class="stack"><h2>Sign on the patient's phone</h2><p class="muted">Scan the code, or open the link. It works for 48 hours and only until the form is signed.</p><p><a class="mono wrap" href="${link}">${link}</a></p></div></section>` : ''}
        <div class="three-col">
          <section class="panel stack"><h3>Sign on this device</h3><p class="small muted">Hand the tablet or screen to the patient.</p><a class="btn primary" href="/app/consent/${f.id}/sign">Open signing screen</a></section>
          <section class="panel stack"><h3>Sign on their phone</h3><p class="small muted">Creates a one-time link and QR code.</p><form method="post" action="/app/consent/${f.id}/link" class="row"><button class="btn" type="submit">Show QR code</button>${f.opt_in ? html`<button class="btn quiet" type="submit" name="send" value="1">Send on WhatsApp</button>` : ''}</form></section>
          <section class="panel stack"><h3>Sign on paper</h3><p class="small muted">Print, sign, then upload the scan or a photo.</p><a class="btn" href="/app/consent/${f.id}/print.pdf" target="_blank" rel="noopener">Download printable PDF</a>
            <form data-upload="/app/consent/${f.id}/scan" class="stack"><div class="field"><label for="sf">Signed scan or photo</label><input id="sf" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></div><div><button class="btn" type="submit">Upload signed scan</button> <span class="small muted" data-upload-status role="status"></span></div></form></section></div>`
        : ''}
      ${f.signed_at ? html`<div class="callout ok" style="margin-bottom:16px">Signed ${showDateTime(f.signed_at)}${f.signer_name ? ` by ${f.signer_name}${f.signer_relation ? ` (${f.signer_relation})` : ''}` : ''}. This form is locked. ${doc ? html`<a href="${signFileLink(doc.id, 10)}" target="_blank" rel="noopener">Open signed copy</a>` : ''}</div>` : ''}
      <article class="panel prose-sm" lang="${f.lang}" style="margin-top:16px"><h3>${w.risks}</h3><p class="pre">${f.risks_text}</p><h3>${w.benefits}</h3><p class="pre">${f.benefits_text}</p><h3>${w.alternatives}</h3><p class="pre">${f.alternatives_text}</p><h3>${w.declarationHead}</h3><p>${w.declaration}</p></article>
      <div class="row" style="margin-top:16px">${f.status === 'pending' && can('clinical') ? confirmForm(`/app/consent/${f.id}/void`, 'Void this form', 'Void this unsigned form? Use this if it was prepared for the wrong procedure.', 'quiet sm') : ''}${deleteControl(req, 'consent', f.id, 'this consent form')}</div>`
  }));
}
router.get('/consent/:id', guard('consent_view'), async (req, res) => { const f = loadForm(req); audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'consent_form.view', entity: 'consent', entityId: f.id }); await formPage(req, res, f); });
router.post('/consent/:id/link', guard('consent_handle'), async (req, res) => {
  const f = loadForm(req);
  const url = `${config.patientPortalUrl}/p/consent/${Consent.issueLink(req.staff.clinic, f.id, by(req))}`;
  if (req.body.send === '1') {
    const patient = D.getPatient(req.staff.clinic.id, f.patient_id);
    const r = await sendTemplate({ clinic: req.staff.clinic, patient, template: 'consent_link', vars: { what: f.title, link: url }, ref: { type: 'consent', id: f.id } });
    // The link is a credential: do not keep it in the message log.
    if (r.messageId) db.run('UPDATE messages SET body = replace(body, ?, ?) WHERE id = ?', url, '[one-time signing link]', r.messageId);
    res.flash(r.sent ? 'Signing link sent on WhatsApp.' : 'The message was not sent. Show the QR code instead.', r.sent ? 'ok' : 'error');
    return res.redirect(`/app/consent/${f.id}`);
  }
  res.set('Cache-Control', 'no-store');
  await formPage(req, res, Consent.getForm(req.staff.clinic.id, f.id), url);
});
router.get('/consent/:id/print.pdf', guard('consent_view'), async (req, res) => {
  const f = loadForm(req);
  const pdf = await Consent.printable(req.staff.clinic, f);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="consent-form.pdf"', 'Cache-Control': 'private, no-store' }).end(pdf);
});
router.get('/consent/:id/sign', guard('consent_handle'), (req, res) => {
  const f = loadForm(req);
  if (f.status !== 'pending') return res.redirect(`/app/consent/${f.id}`);
  res.set('Cache-Control', 'no-store').send(authPage({ title: f.title, lang: f.lang, wide: true, clinic: req.staff.clinic, body: signingForm(req.staff.clinic, f, `/app/consent/${f.id}/sign`, req.flash) }));
});
router.post('/consent/:id/sign', guard('consent_handle'), async (req, res) => {
  const f = loadForm(req);
  await Consent.signDigitally(req.staff.clinic, f.id, req.body, 'digital_tablet', by(req));
  res.flash('Signed. The signed copy is saved to the patient\'s record.');
  res.redirect(`/app/consent/${f.id}`);
});
router.post('/consent/:id/scan', guard('consent_handle'), upload, (req, res) => {
  const f = loadForm(req);
  Consent.uploadScan(req.staff.clinic, f.id, uploadedFile(req), req.staff.user.id, by(req));
  res.json({ ok: true });
});
router.post('/consent/:id/void', guard('clinical'), (req, res) => {
  Consent.voidForm(req.staff.clinic, req.params.id, by(req));
  res.flash('Form voided.');
  res.redirect(`/app/consent/${req.params.id}`);
});
