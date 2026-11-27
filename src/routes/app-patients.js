import { Router, raw as rawBody } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, track } from '../views/layout.js';
import { slotPicker, confirmForm } from '../views/components.js';
import { localToIso, showDateTime, showDateYear, showLocalDate, localDate, addMonthsDate, nowIso } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { id } from '../lib/ids.js';
import { signFileLink } from '../lib/auth.js';
import { LANGS } from '../lib/templates.js';
import { normalizePhone } from '../lib/phone.js';
import { parseCsv, toCsv } from '../lib/csv.js';
import { sendTemplate } from '../lib/whatsapp/index.js';

export const router = Router();
const by = (req) => ({ actor: actor(req), source: 'front_desk' });
const back = (req, fallback) => { try { const u = new URL(req.get('referer') || ''); return u.host === req.get('host') ? u.pathname + u.search : fallback; } catch { return fallback; } };

function loadPatient(req) {
  const p = D.getPatient(req.staff.clinic.id, req.params.id);
  if (!p) throw new D.UserError('Patient not found.', 404);
  return p;
}

/* ---------- list + create ---------- */
router.get('/patients', guard('patients'), (req, res) => {
  const { clinic } = req.staff;
  const q = String(req.query.q || '').slice(0, 60);
  const rows = D.searchPatients(clinic.id, q);
  const langOpts = Object.entries(LANGS).map(([k, v]) => html`<option value="${k}" ${k === clinic.default_lang ? raw('selected') : ''}>${v}</option>`);
  res.send(staffPage(req, {
    title: 'Patients',
    body: html`${pageHead('Patients', `${rows.length} ${q ? 'matching' : 'in this clinic'}`)}
      <form method="get" action="/app/patients" class="row" role="search"><div class="grow"><label class="hide" for="q">Search</label><input id="q" name="q" value="${q}" placeholder="Search by name or phone" type="search"></div><button class="btn" type="submit">Search</button></form>
      <details class="panel" style="margin:16px 0" ${req.query.add ? raw('open') : ''}><summary style="cursor:pointer;font-weight:700">${icon('plus')} Add a patient</summary>
        <form method="post" action="/app/patients" class="stack" style="margin-top:14px">
          <div class="form-grid">
            <div class="field"><label for="name">Full name</label><input id="name" name="name" required autocomplete="off"></div>
            <div class="field"><label for="phone">Mobile number</label><input id="phone" name="phone" inputmode="tel" placeholder="98400 12345" required><div class="hint">Family members can share a number.</div></div>
            <div class="field"><label for="lang">Message language</label><select id="lang" name="lang">${langOpts}</select></div>
            <div class="field"><label for="dob">Date of birth <span class="opt">optional</span></label><input id="dob" name="dob" type="date"></div>
          </div>
          <label class="check"><input type="checkbox" name="optIn" value="1"> <span>The patient agreed to receive WhatsApp reminders and follow-ups about their care. <span class="muted">Tick only if they said yes. This is recorded.</span></span></label>
          <div><button class="btn primary" type="submit">Add patient</button></div>
        </form></details>
      ${rows.length ? html`<div class="tablewrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Language</th><th>WhatsApp</th><th>Last visit</th><th class="right">Active treatments</th></tr></thead><tbody>
        ${rows.map((p) => html`<tr><td><a class="name" href="/app/patients/${p.id}">${p.name}</a></td><td class="mono">${p.phone}</td><td>${LANGS[p.lang]}</td><td>${p.opt_in ? chip('Opted in', 'ok') : chip('No consent', 'warn')}</td><td>${p.last_visit_on ? showLocalDate(p.last_visit_on) : html`<span class="muted">None yet</span>`}</td><td class="right num">${p.active_treatments}</td></tr>`)}</tbody></table></div>`
        : empty(q ? 'No patients match' : 'No patients yet', html`Add a patient above or <a href="/app/import">import your existing list</a>.`)}`
  }));
});
router.post('/patients', guard('patients'), async (req, res) => {
  const { clinic } = req.staff;
  const p = D.createPatient(clinic, { ...req.body, optIn: req.body.optIn === '1' }, by(req));
  if (p.opt_in) await sendTemplate({ clinic, patient: p, template: 'welcome_optin', dedupeKey: `welcome:${p.id}` });
  res.flash(`${p.name} added.`);
  res.redirect(`/app/patients/${p.id}`);
});

/* ---------- patient record ---------- */
router.get('/patients/:id', guard('patients'), (req, res) => {
  const { clinic, role } = req.staff;
  const p = loadPatient(req);
  audit({ clinicId: clinic.id, ...actor(req), action: 'patient.view', entity: 'patient', entityId: p.id });
  const treatments = db.all('SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? ORDER BY created_at DESC', p.id, clinic.id)
    .map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const appts = db.all('SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? ORDER BY starts_at DESC LIMIT 12', p.id, clinic.id);
  const docs = db.all('SELECT * FROM documents WHERE patient_id = ? AND clinic_id = ? ORDER BY created_at DESC', p.id, clinic.id);
  const msgs = db.all('SELECT * FROM messages WHERE patient_id = ? AND clinic_id = ? ORDER BY created_at DESC LIMIT 12', p.id, clinic.id).reverse();
  const family = p.household_id ? db.all('SELECT id, name FROM patients WHERE clinic_id = ? AND household_id = ? AND id != ? AND deleted_at IS NULL', clinic.id, p.household_id, p.id) : [];
  const focus = req.query.sitting ? db.get('SELECT s.*, t.name AS tname, t.total_sittings FROM sittings s JOIN treatments t ON t.id = s.treatment_id WHERE s.id = ? AND s.clinic_id = ?', req.query.sitting, clinic.id) : null;
  const docsList = D.dentists(clinic.id);
  const recalls = db.all("SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.patient_id = ? AND r.clinic_id = ? AND r.status != 'done' ORDER BY r.due_on", p.id, clinic.id);

  const schedForm = (s) => html`<form method="post" action="/app/sittings/${s.id}/schedule" class="stack panel" style="margin-top:8px">${slotPicker({ dentist: '' })}<div><button class="btn primary sm" type="submit">${s.scheduled_at ? 'Move sitting' : 'Schedule sitting'}</button></div></form>`;

  res.send(staffPage(req, {
    title: p.name,
    body: html`${pageHead(p.name, html`<span class="mono">${p.phone}</span> · ${LANGS[p.lang]} · ${p.opt_in ? 'WhatsApp consent recorded' : 'No WhatsApp consent'}`,
      html`<a class="btn" href="tel:${p.phone}">${icon('phone')} Call</a><a class="btn primary" href="/app/appointments?book=1#book">${icon('plus')} Book visit</a>`)}
      ${family.length ? html`<p class="small muted">Household: ${family.map((f, i) => html`${i ? ', ' : ''}<a href="/app/patients/${f.id}">${f.name}</a>`)}</p>` : ''}

      ${focus && focus.status !== 'done' ? html`<section class="panel" style="border-color:var(--accent);margin:16px 0"><h2>Set the next sitting</h2><p class="muted">${focus.tname}, sitting ${focus.seq} of ${focus.total_sittings}. The patient is reminded ${clinic.reminder_days_before} days before.</p>${schedForm(focus)}</section>` : ''}

      <section class="section" id="treatments"><header><h2>Treatments</h2></header>
        ${treatments.length ? treatments.map((t) => html`<div class="panel" style="margin-bottom:12px">
          <div class="row between"><div><h3>${t.name}</h3><div class="small muted">${t.total_sittings} sittings · ${rupees(t.fee_per_sitting)} per sitting</div></div>${statusChip(t.status)}</div>
          <div style="margin:12px 0">${track(t.sittings)}</div>
          <div class="tablewrap"><table><tbody>${t.sittings.map((s) => html`<tr><td class="mono">Sitting ${s.seq}</td><td>${statusChip(s.status)}</td><td>${s.scheduled_at ? showDateTime(s.scheduled_at) : html`<span class="muted">No date yet</span>`}</td>
            <td class="actions">${t.status === 'active' && s.status !== 'done' ? html`<details style="display:inline-block;text-align:left"><summary class="btn sm">${s.scheduled_at ? 'Move' : 'Schedule'}</summary>${schedForm(s)}</details> ${confirmForm(`/app/sittings/${s.id}/done`, 'Mark done', 'Mark this sitting as done without a visit?', 'quiet sm')}` : ''}</td></tr>`)}</tbody></table></div>
          ${t.status === 'active' ? html`<div style="margin-top:10px">${confirmForm(`/app/treatments/${t.id}/abandon`, 'Stop this treatment', 'Stop reminders and mark this treatment as abandoned?', 'quiet sm')}</div>` : ''}</div>`)
          : empty('No treatments', 'Add a multi-sitting treatment below. Reminders and follow-ups run from it.')}
        <details class="panel" ${treatments.length ? '' : raw('open')}><summary style="cursor:pointer;font-weight:700">${icon('plus')} Start a treatment</summary>
          <form method="post" action="/app/patients/${p.id}/treatments" class="stack" style="margin-top:14px"><div class="form-grid">
            <div class="field"><label for="tn">Treatment</label><input id="tn" name="name" list="tlist" placeholder="Root canal" required><datalist id="tlist"><option>Root canal</option><option>Implant</option><option>Clear aligners</option><option>Crown and bridge</option><option>Orthodontic braces</option></datalist></div>
            <div class="field"><label for="ts">Number of sittings</label><input id="ts" name="totalSittings" type="number" min="1" max="24" value="3" required></div>
            <div class="field"><label for="tf">Fee per sitting (₹)</label><input id="tf" name="feePerSitting" type="number" min="0" step="50" value="0"><div class="hint">Used only to estimate recovered revenue.</div></div>
            ${docsList.length ? html`<div class="field"><label for="td">Dentist</label><select id="td" name="dentistId"><option value="">Any</option>${docsList.map((d) => html`<option value="${d.id}">${d.name}</option>`)}</select></div>` : ''}
          </div><div><button class="btn primary" type="submit">Start treatment</button></div></form></details>
      </section>

      <div class="two-col" style="margin-top:32px">
        <section><header class="label" style="margin-bottom:8px">Visits</header>
          ${appts.length ? html`<ul class="list">${appts.map((a) => html`<li><span><strong>${showDateTime(a.starts_at)}</strong><br><span class="small muted">${a.reason || 'Visit'}</span></span>${statusChip(a.status)}</li>`)}</ul>` : empty('No visits yet', '')}
          ${recalls.length ? html`<p class="label" style="margin:16px 0 8px">Recalls</p><ul class="list">${recalls.map((r) => html`<li><span>${r.label}<br><span class="small muted">Due ${showLocalDate(r.due_on)}</span></span>${statusChip(r.status)}</li>`)}</ul>` : ''}
          <details class="panel" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Schedule a post-op check-in</summary>
            <form method="post" action="/app/patients/${p.id}/postop" class="stack" style="margin-top:12px"><div class="field"><label for="pp">Procedure just done</label><input id="pp" name="procedure" placeholder="Extraction" required></div>
            <p class="hint">${clinic.postop_hours} hours from now the patient gets a WhatsApp check-in. A reply of 2 puts them on Call today. This is an alert for your team, not clinical monitoring.</p>
            <div><button class="btn" type="submit">Schedule check-in</button></div></form></details>
        </section>
        <section><header class="label" style="margin-bottom:8px">Records shared with the patient</header>
          ${docs.length ? html`<ul class="list">${docs.map((d) => html`<li><span><strong>${d.title}</strong><br><span class="small muted">${d.kind} · ${showDateYear(d.created_at)} ${d.shared ? '' : '· not shared'}</span></span>
            <span class="row">${d.path ? html`<a class="btn sm" href="${signFileLink(d.id, 10)}" target="_blank" rel="noopener">Open</a>` : ''}${confirmForm(`/app/documents/${d.id}/delete`, 'Delete', 'Delete this record permanently?', 'quiet sm')}</span></li>`)}</ul>` : empty('No records', 'Add a prescription or upload an X-ray.')}
          <details class="panel" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Write a prescription or note</summary>
            <form method="post" action="/app/patients/${p.id}/documents" class="stack" style="margin-top:12px">
              <div class="field"><label for="dk">Type</label><select id="dk" name="kind"><option value="prescription">Prescription</option><option value="report">Report</option><option value="note">Note</option></select></div>
              <div class="field"><label for="dt">Title</label><input id="dt" name="title" required placeholder="Post-extraction prescription"></div>
              <div class="field"><label for="db">Details</label><textarea id="db" name="body" required></textarea></div>
              <label class="check"><input type="checkbox" name="shared" value="1" checked> Show in the patient's app</label>
              <div><button class="btn primary" type="submit">Save</button></div></form></details>
          <details class="panel" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Upload an X-ray or report</summary>
            <form class="stack" style="margin-top:12px" data-upload="/app/patients/${p.id}/documents/upload">
              <div class="field"><label for="uf">File <span class="opt">PDF, JPG, PNG or WebP, up to 10 MB</span></label><input id="uf" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required></div>
              <div class="field"><label for="ut">Title</label><input id="ut" name="title" required placeholder="OPG X-ray"></div>
              <div class="field"><label for="uk">Type</label><select id="uk" name="kind"><option value="xray">X-ray</option><option value="report">Report</option><option value="prescription">Prescription</option></select></div>
              <label class="check"><input type="checkbox" name="shared" checked> Show in the patient's app</label>
              <div><button class="btn primary" type="submit">Upload</button> <span class="small muted" data-upload-status role="status"></span></div></form></details>
        </section>
      </div>

      <section class="section"><header><h2>Messages</h2><a href="/app/messages">Message log</a></header>
        ${msgs.length ? html`<div class="thread panel">${msgs.map((m) => html`<div class="bub ${m.direction === 'out' ? 'out' : ''}">${m.body}<time>${showDateTime(m.created_at)} · ${m.status}</time></div>`)}</div>` : empty('No messages yet', 'Reminders sent to this patient show up here.')}
      </section>

      <section class="section"><header><h2>Consent and data</h2></header>
        <div class="panel stack"><div class="row between"><div><strong>WhatsApp messages</strong><div class="small muted">${p.opt_in ? `Opted in ${showDateYear(p.opt_in_at)}` : 'The patient has not agreed. Reminders will not be sent; this patient lands on Call today instead.'}</div></div>
          <form method="post" action="/app/patients/${p.id}/optin"><input type="hidden" name="on" value="${p.opt_in ? '0' : '1'}"><button class="btn ${p.opt_in ? 'quiet' : 'primary'}" type="submit">${p.opt_in ? 'Withdraw consent' : 'Record consent'}</button></form></div>
          <div class="row"><a class="btn quiet" href="/app/patients/${p.id}/export.json">Download all data (JSON)</a>
          ${role === 'owner' ? confirmForm(`/app/patients/${p.id}/erase`, 'Erase patient data', `Permanently erase ${p.name}'s personal data? This cannot be undone.`, 'danger') : ''}</div></div>
      </section>`
  }));
});

router.post('/patients/:id/optin', guard('patients'), (req, res) => {
  const p = loadPatient(req);
  D.setOptIn(req.staff.clinic, p, req.body.on === '1', 'front_desk', actor(req));
  res.flash(req.body.on === '1' ? 'Consent recorded.' : 'Consent withdrawn. No further WhatsApp messages will be sent.');
  res.redirect(`/app/patients/${p.id}`);
});
router.get('/patients/:id/export.json', guard('patients'), (req, res) => {
  const p = loadPatient(req);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'patient.export', entity: 'patient', entityId: p.id });
  res.set({ 'Content-Disposition': `attachment; filename="patient-${p.id}.json"`, 'Cache-Control': 'no-store' }).json(D.exportPatient(req.staff.clinic, p.id));
});
router.post('/patients/:id/erase', guard('settings'), (req, res) => {
  const p = loadPatient(req);
  D.erasePatient(req.staff.clinic, p.id, { actor: actor(req) }, (rel) => fs.rmSync(path.join(config.filesDir, rel), { force: true }));
  res.flash('Patient data erased.');
  res.redirect('/app/patients');
});

/* ---------- treatments ---------- */
router.post('/patients/:id/treatments', guard('treatments'), (req, res) => {
  const p = loadPatient(req);
  D.createTreatment(req.staff.clinic, p, req.body, by(req));
  const first = db.get("SELECT s.id FROM sittings s JOIN treatments t ON t.id = s.treatment_id WHERE t.patient_id = ? AND t.clinic_id = ? ORDER BY t.created_at DESC, s.seq LIMIT 1", p.id, req.staff.clinic.id);
  res.flash('Treatment started. Set the date of the first sitting.');
  res.redirect(`/app/patients/${p.id}?sitting=${first.id}`);
});
router.post('/sittings/:id/schedule', guard('treatments'), (req, res) => {
  if (!req.body.date || !req.body.time) throw new D.UserError('Choose a date and time.');
  D.scheduleSitting(req.staff.clinic, req.params.id, localToIso(req.body.date, req.body.time), by(req));
  const s = db.get('SELECT patient_id FROM sittings WHERE id = ?', req.params.id);
  res.flash('Sitting scheduled. The patient will be reminded before it.');
  res.redirect(`/app/patients/${s.patient_id}`);
});
router.post('/sittings/:id/done', guard('treatments'), (req, res) => {
  D.markSittingDone(req.staff.clinic, req.params.id, by(req));
  res.flash('Sitting marked done.');
  res.redirect(back(req, '/app/treatments'));
});
router.post('/treatments/:id/abandon', guard('treatments'), (req, res) => {
  const c = req.staff.clinic;
  const r = db.run("UPDATE treatments SET status = 'abandoned' WHERE id = ? AND clinic_id = ? AND status = 'active'", req.params.id, c.id);
  if (r.changes) {
    db.run("UPDATE appointments SET status = 'cancelled' WHERE clinic_id = ? AND status = 'booked' AND sitting_id IN (SELECT id FROM sittings WHERE treatment_id = ?)", c.id, req.params.id);
    db.run("UPDATE sittings SET status = 'missed' WHERE treatment_id = ? AND status IN ('scheduled','confirmed','no_reply','reschedule_requested','unscheduled')", req.params.id);
    db.run("UPDATE tasks SET resolved_at = ?, outcome = 'stopped' WHERE clinic_id = ? AND resolved_at IS NULL AND ref_type = 'sitting' AND ref_id IN (SELECT id FROM sittings WHERE treatment_id = ?)", nowIso(), c.id, req.params.id);
    audit({ clinicId: c.id, ...actor(req), action: 'treatment.abandon', entity: 'treatment', entityId: req.params.id });
  }
  res.flash('Treatment stopped.');
  res.redirect(back(req, '/app/treatments'));
});
router.post('/patients/:id/postop', guard('patients'), (req, res) => {
  const p = loadPatient(req);
  D.createPostop(req.staff.clinic, p, req.body.procedure, nowIso(), by(req));
  res.flash(`Check-in scheduled for ${req.staff.clinic.postop_hours} hours from now.`);
  res.redirect(`/app/patients/${p.id}`);
});

router.get('/treatments', guard('treatments'), (req, res) => {
  const { clinic } = req.staff;
  const filter = ['active', 'unscheduled', 'completed', 'abandoned'].includes(req.query.filter) ? req.query.filter : 'active';
  let rows = db.all(
    `SELECT t.*, p.name AS pname FROM treatments t JOIN patients p ON p.id = t.patient_id WHERE t.clinic_id = ? AND p.deleted_at IS NULL
     AND t.status = ? ORDER BY t.created_at DESC LIMIT 300`, clinic.id, filter === 'unscheduled' ? 'active' : filter);
  rows = rows.map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const nextOf = (t) => t.sittings.find((s) => s.status !== 'done');
  if (filter === 'unscheduled') rows = rows.filter((t) => { const n = nextOf(t); return n && !['scheduled', 'confirmed', 'no_reply', 'reschedule_requested'].includes(n.status); });
  const tab = (k, l) => html`<a href="/app/treatments?filter=${k}" ${filter === k ? raw('aria-current="page"') : ''}>${l}</a>`;
  res.send(staffPage(req, {
    title: 'Treatments',
    body: html`${pageHead('Treatment tracker', 'Every multi-sitting treatment and where it stands. Red marks are patients slipping away.')}
      <nav class="tabs" aria-label="Filter">${tab('active', 'Active')}${tab('unscheduled', 'Needs a date')}${tab('completed', 'Completed')}${tab('abandoned', 'Abandoned')}</nav>
      ${rows.length ? html`<div class="tablewrap"><table><thead><tr><th>Patient</th><th>Treatment</th><th>Progress</th><th>Next sitting</th><th></th></tr></thead><tbody>
        ${rows.map((t) => { const n = nextOf(t); return html`<tr><td><a class="name" href="/app/patients/${t.patient_id}">${t.pname}</a></td><td>${t.name}</td><td>${track(t.sittings)}</td>
          <td>${n ? (n.scheduled_at ? html`${showDateTime(n.scheduled_at)} ${statusChip(n.status)}` : html`<span class="muted">Not scheduled</span>`) : html`<span class="muted">All done</span>`}</td>
          <td class="actions">${n && !n.scheduled_at && t.status === 'active' ? html`<a class="btn sm primary" href="/app/patients/${t.patient_id}?sitting=${n.id}">Set date</a>` : ''}</td></tr>`; })}</tbody></table></div>`
        : empty('Nothing here', filter === 'unscheduled' ? 'Every active treatment has an upcoming sitting.' : 'No treatments in this view.')}`
  }));
});

/* ---------- documents ---------- */
const sniff = (b) => {
  if (b.length > 4 && b.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
};
router.post('/patients/:id/documents', guard('records'), (req, res) => {
  const p = loadPatient(req);
  const kind = ['prescription', 'report', 'note'].includes(req.body.kind) ? req.body.kind : 'note';
  const title = String(req.body.title || '').trim().slice(0, 120);
  const body = String(req.body.body || '').trim().slice(0, 8000);
  if (!title || !body) throw new D.UserError('Add a title and details.');
  const did = id('doc_');
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, body, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)', did, req.staff.clinic.id, p.id, kind, title, body, req.body.shared ? 1 : 0, req.staff.user.id, nowIso());
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.create', entity: 'document', entityId: did });
  res.flash('Saved.');
  res.redirect(`/app/patients/${p.id}`);
});
router.post('/patients/:id/documents/upload', guard('records'), rawBody({ type: () => true, limit: '10mb' }), (req, res) => {
  const p = loadPatient(req);
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) throw new D.UserError('Choose a file.');
  const mime = sniff(buf);
  if (!mime) throw new D.UserError('Only PDF, JPG, PNG or WebP files are accepted.');
  const title = decodeURIComponent(String(req.get('x-title') || 'Document')).slice(0, 120) || 'Document';
  const kind = ['xray', 'report', 'prescription'].includes(req.get('x-kind')) ? req.get('x-kind') : 'report';
  const did = id('doc_');
  const rel = path.join(req.staff.clinic.id, did);
  fs.mkdirSync(path.join(config.filesDir, req.staff.clinic.id), { recursive: true });
  fs.writeFileSync(path.join(config.filesDir, rel), buf, { mode: 0o600 });
  db.run('INSERT INTO documents (id, clinic_id, patient_id, kind, title, mime, path, size, shared, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    did, req.staff.clinic.id, p.id, kind, title, mime, rel, buf.length, req.get('x-shared') === '0' ? 0 : 1, req.staff.user.id, nowIso());
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.upload', entity: 'document', entityId: did });
  res.json({ ok: true });
});
router.post('/documents/:id/delete', guard('records'), (req, res) => {
  const d = db.get('SELECT * FROM documents WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id);
  if (!d) throw new D.UserError('Record not found.', 404);
  if (d.path) fs.rmSync(path.join(config.filesDir, d.path), { force: true });
  db.run('DELETE FROM documents WHERE id = ?', d.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'document.delete', entity: 'document', entityId: d.id });
  res.flash('Record deleted.');
  res.redirect(back(req, '/app/patients'));
});

/* ---------- import ---------- */
const IMPORT_COLS = ['name', 'phone', 'language', 'last_visit', 'whatsapp_consent'];
router.get('/import/template.csv', guard('patients'), (req, res) => {
  res.type('text/csv').set('Content-Disposition', 'attachment; filename="svastha-import-template.csv"')
    .send(toCsv([IMPORT_COLS, ['Meera Krishnan', '9840012345', 'en', '2026-05-12', 'yes'], ['Ravi Iyer', '9840099999', 'ta', '', 'no']]));
});
router.get('/import', guard('patients'), (req, res) => {
  res.send(staffPage(req, {
    title: 'Import',
    body: html`${pageHead('Import patients', 'Bring your existing list from any software. Export it as CSV, match the columns below, and paste or choose the file.')}
      <div class="two-col"><form method="post" action="/app/import" class="stack panel">
        <div class="field"><label for="file">Choose a CSV file</label><input id="file" type="file" accept=".csv,text/csv" data-fill="#csv"></div>
        <div class="field"><label for="csv">Or paste the rows</label><textarea id="csv" name="csv" rows="10" required spellcheck="false" placeholder="name,phone,language,last_visit,whatsapp_consent"></textarea></div>
        <label class="check"><input type="checkbox" name="confirm" required> <span>Where the file says <span class="mono">yes</span> for WhatsApp consent, the patient agreed to receive reminders about their care.</span></label>
        <div><button class="btn primary" type="submit">Import patients</button></div></form>
        <div class="stack"><div class="panel"><h3>Columns</h3><dl class="kv" style="margin-top:10px"><dt class="mono">name</dt><dd>Required</dd><dt class="mono">phone</dt><dd>Required. 10-digit Indian mobile</dd><dt class="mono">language</dt><dd>en, hi or ta. Defaults to ${req.staff.clinic.default_lang}</dd><dt class="mono">last_visit</dt><dd>YYYY-MM-DD. Sets recall dates</dd><dt class="mono">whatsapp_consent</dt><dd>yes or no</dd></dl><p style="margin-top:12px"><a class="btn sm" href="/app/import/template.csv">Download template</a></p></div>
          <div class="callout info">Patients whose last visit was more than 12 months ago go straight onto the <strong>lapsed</strong> list under Call today, so you can win them back.</div></div></div>`
  }));
});
router.post('/import', guard('patients'), (req, res) => {
  const { clinic } = req.staff;
  const rows = parseCsv(req.body.csv || '');
  if (rows.length < 2) throw new D.UserError('Add a header row and at least one patient.');
  if (rows.length > 5001) throw new D.UserError('Import up to 5,000 patients at a time.');
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  if (!head.includes('name') || !head.includes('phone')) throw new D.UserError('The first row must include name and phone columns.');
  const col = (r, k) => (r[head.indexOf(k)] ?? '').trim();
  const rules = db.all('SELECT * FROM recall_rules WHERE clinic_id = ? AND active = 1', clinic.id);
  const today = localDate();
  let created = 0, lapsed = 0; const skipped = [];
  db.tx(() => {
    rows.slice(1).forEach((r, i) => {
      try {
        const p = D.createPatient(clinic, { name: col(r, 'name'), phone: col(r, 'phone'), lang: col(r, 'language') || clinic.default_lang, optIn: /^(yes|y|true|1)$/i.test(col(r, 'whatsapp_consent')) }, { actor: actor(req), source: 'import' });
        created++;
        const lv = col(r, 'last_visit');
        if (/^\d{4}-\d{2}-\d{2}$/.test(lv) && lv <= today) {
          db.run('UPDATE patients SET last_visit_on = ? WHERE id = ?', lv, p.id);
          for (const rule of rules) {
            const due = addMonthsDate(lv, rule.interval_months);
            const overdueDays = (new Date(today) - new Date(due)) / 86400e3;
            const rid = id('rl_');
            if (overdueDays > 30) { db.run("INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on, status, lapsed_at) VALUES (?,?,?,?,?,'lapsed',?)", rid, clinic.id, p.id, rule.id, due, nowIso()); }
            else db.run('INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on) VALUES (?,?,?,?,?)', rid, clinic.id, p.id, rule.id, due);
            if (overdueDays > 30 && rule === rules[0]) { D.openTask(clinic.id, p.id, 'lapsed_recall', 'recall', rid, `${rule.label} was due ${showLocalDate(due)}. Last visit ${showLocalDate(lv)}. Win them back.`); lapsed++; }
          }
        }
      } catch (e) { if (e instanceof D.UserError) skipped.push(`Row ${i + 2}: ${e.message}`); else throw e; }
    });
  });
  audit({ clinicId: clinic.id, ...actor(req), action: 'patients.import', meta: { created, skipped: skipped.length } });
  res.flash(`Imported ${created} patients. ${lapsed ? `${lapsed} lapsed patients are on Call today. ` : ''}${skipped.length ? `Skipped ${skipped.length}: ${skipped.slice(0, 3).join(' ')}` : ''}`, skipped.length && !created ? 'error' : 'ok');
  res.redirect('/app/patients');
});
