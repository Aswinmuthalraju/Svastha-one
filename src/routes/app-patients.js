/** Patient list and the patient record. The record is split into tabs by what each role may see. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, track, planAllows, reportsSubNav, dailySubNav } from '../views/layout.js';
import { slotPicker, confirmForm, deleteControl } from '../views/components.js';
import { localToIso, showDateTime, showDateYear, showLocalDate, nowIso } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { LANGS } from '../lib/templates.js';
import { sendTemplate } from '../lib/whatsapp/index.js';
import { noShowBadge } from './app-today.js';
import { recordsTab, teethTab, labTab, consentTab } from './app-clinical.js';
import { billingTab } from './app-billing.js';
import { Router, by, back, loadPatient, dayRange } from './util.js';
import { localDate } from '../lib/dates.js';

export const router = Router();

/* ---------- list + create ---------- */
router.get('/patients', guard('patients'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const q = String(req.query.q || '').slice(0, 60);
  const noConsent = req.query.filter === 'noconsent';
  let rows = D.searchPatients(clinic.id, q, noConsent ? 2000 : 200);
  if (noConsent) rows = rows.filter((p) => !p.opt_in);
  const total = db.get('SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL', clinic.id).n;
  const langOpts = Object.entries(LANGS).map(([k, v]) => html`<option value="${k}" ${k === clinic.default_lang ? raw('selected') : ''}>${v}</option>`);
  res.send(staffPage(req, {
    title: t('Patients'),
    body: html`${pageHead(t('Patients'), q || noConsent ? `${rows.length} matching` : `${total} in this clinic`)}
      <form method="get" action="/app/patients" class="row" role="search"><div class="grow"><label class="sr-only" for="q">${t('Search')}</label><input id="q" name="q" value="${q}" placeholder="Search by name or phone" aria-label="${t('Search')}" type="search"></div><button class="btn" type="submit">${t('Search')}</button></form>
      <nav class="tabs" aria-label="Filter" style="margin-top:12px"><a href="/app/patients" ${noConsent ? '' : raw('aria-current="page"')}>All</a><a href="/app/patients?filter=noconsent" ${noConsent ? raw('aria-current="page"') : ''}>${t('No WhatsApp consent')}</a></nav>
      <details class="panel" style="margin:16px 0" ${req.query.add || !total ? raw('open') : ''}><summary>${icon('plus')} ${t('Add a patient')}</summary>
        <form method="post" action="/app/patients" class="stack" style="margin-top:14px">
          <div class="form-grid">
            <div class="field"><label for="name">Full name</label><input id="name" name="name" required autocomplete="off"></div>
            <div class="field"><label for="phone">Mobile number</label><input id="phone" name="phone" inputmode="tel" placeholder="98400 12345" required><div class="hint">Family members can share a number.</div></div>
            <div class="field"><label for="lang">Message language</label><select id="lang" name="lang">${langOpts}</select></div>
            <div class="field"><label for="dob">Date of birth <span class="opt">optional</span></label><input id="dob" name="dob" type="date"></div>
          </div>
          <label class="check"><input type="checkbox" name="optIn" value="1"> <span>The patient agreed to receive WhatsApp reminders and follow-ups about their care. <span class="muted">Tick only if they said yes. This is recorded.</span></span></label>
          <div><button class="btn primary" type="submit">${t('Add patient')}</button></div>
        </form></details>
      ${rows.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Name</th><th>Phone</th><th>Language</th><th>WhatsApp</th><th>Last visit</th><th class="right">Active treatments</th></tr></thead><tbody>
        ${rows.map((p) => html`<tr><td data-th="Name"><a class="name" href="/app/patients/${p.id}">${p.name}</a></td><td class="mono" data-th="Phone">${p.phone}</td><td data-th="Language">${LANGS[p.lang]}</td><td data-th="WhatsApp">${p.opt_in ? chip('Opted in', 'ok') : chip('No consent', 'warn')}</td><td data-th="Last visit">${p.last_visit_on ? showLocalDate(p.last_visit_on) : html`<span class="muted">None yet</span>`}</td><td class="right num" data-th="Active treatments">${p.active_treatments}</td></tr>`)}</tbody></table></div>`
        : empty(q || noConsent ? 'No patients match' : 'No patients yet', 'Add a patient above.')}`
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
const tabsFor = (req) => {
  const { can } = req.staff;
  return [
    ['overview', 'Overview', true],
    ['records', 'Visits & notes', can('records_view')],
    ['teeth', 'Dental chart', can('records_view')],
    ['treatments', 'Treatment plan', can('treatments')],
    ['rx', 'Prescriptions', can('records_view')],
    ['lab', 'Lab', can('lab_view')],
    ['consent', 'Consent & forms', can('consent_view')],
    ['billing', 'Billing', can('billing')]
  ].filter((x) => x[2]);
};

function overview(req, p) {
  const { clinic } = req.staff;
  const appts = db.all('SELECT * FROM appointments WHERE patient_id = ? AND clinic_id = ? ORDER BY starts_at DESC LIMIT 10', p.id, clinic.id);
  const activeTx = db.all("SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? AND status = 'active' ORDER BY created_at DESC", p.id, clinic.id);
  const recalls = planAllows(clinic, 'retention') ? db.all("SELECT r.*, ru.label FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id WHERE r.patient_id = ? AND r.clinic_id = ? AND r.status != 'done' ORDER BY r.due_on", p.id, clinic.id) : [];
  const msgs = db.all('SELECT * FROM messages WHERE patient_id = ? AND clinic_id = ? ORDER BY created_at DESC LIMIT 8', p.id, clinic.id).reverse();
  const erasure = db.get("SELECT * FROM tasks WHERE clinic_id = ? AND patient_id = ? AND kind = 'erasure_request' AND resolved_at IS NULL", clinic.id, p.id);
  const confirm = req.staff.prefs.confirmSend ? raw('data-confirm="Send this WhatsApp message now?"') : '';
  return html`<div class="two-col">
      <section class="stack">
        <div class="panel stack">
          <div class="row between"><header class="label">Visits</header><a class="small" href="/app/appointments?book=1&patient=${p.id}#book">Book visit</a></div>
          ${appts.length ? html`<ul class="list">${appts.map((a) => html`<li><span><strong>${showDateTime(a.starts_at)}</strong><br><span class="small muted">${a.reason || 'Visit'}${a.no_show_reason ? ` · ${a.no_show_reason}` : ''}</span></span><span class="row">${statusChip(a.status)}${deleteControl(req, 'appointment', a.id, 'this appointment')}</span></li>`)}</ul>` : empty('No visits yet', '')}
        </div>
        ${activeTx.length ? html`<div class="panel stack">
          <div class="row between"><header class="label">Active treatments</header><a class="small" href="/app/patients/${p.id}?tab=treatments">Manage →</a></div>
          <ul class="list">${activeTx.map((t) => html`<li><span><strong>${t.name}</strong><br><span class="small muted">${t.total_sittings} sittings · ${rupees(t.fee_per_sitting)}/sitting</span></span>${statusChip(t.status)}</li>`)}</ul>
        </div>` : ''}
        ${recalls.length ? html`<div class="panel stack"><header class="label">Recalls</header><ul class="list">${recalls.map((r) => html`<li><span>${r.label}<br><span class="small muted">Due ${showLocalDate(r.due_on)}</span></span>${statusChip(r.status)}</li>`)}</ul></div>` : ''}
      </section>
      <section class="stack">
        <details class="panel"><summary>WhatsApp messages${msgs.length ? ` (${msgs.length})` : ''}</summary><div class="stack" style="margin-top:12px">
          ${msgs.length ? html`<div class="thread panel">${msgs.map((m) => html`<div class="bub ${m.direction === 'out' ? 'out' : ''}">${m.body}<time>${showDateTime(m.created_at)} · ${m.status}</time></div>`)}</div>` : empty('No messages yet', 'Reminders sent to this patient show up here.')}
          ${p.opt_in ? html`<form method="post" action="/app/patients/${p.id}/send-booking-link" ${confirm}><button class="btn sm" type="submit">${icon('chat')} Send booking link on WhatsApp</button></form>` : ''}
        </div></details>
        ${planAllows(clinic, 'retention') && req.staff.can('patients') ? html`<details class="panel"><summary>Schedule a post-op check-in</summary>
          <form method="post" action="/app/patients/${p.id}/postop" class="stack" style="margin-top:12px"><div class="field"><label for="pp">Procedure just done</label><input id="pp" name="procedure" placeholder="Extraction" required></div>
          <p class="hint">${clinic.postop_hours} hours from now the patient gets a WhatsApp check-in. A reply of 2 puts them on Call today. This is an alert for your team, not clinical monitoring.</p>
          <div><button class="btn" type="submit">Schedule check-in</button></div></form></details>` : ''}
      </section></div>
    <details class="panel" style="margin-top:20px"><summary>Full history (visits, treatments, records)</summary><div style="margin-top:14px">${timelineTab(req, p)}</div></details>
    <details class="panel" style="margin-top:20px" ${erasure ? raw('open') : ''}><summary>Privacy, consent &amp; data ${erasure ? chip('Deletion requested', 'warn') : ''}</summary>
      <div class="stack" style="margin-top:14px">
        <div class="row between"><div><strong>WhatsApp messages</strong><div class="small muted">${p.opt_in ? `Opted in ${showDateYear(p.opt_in_at)}` : 'The patient has not agreed. Reminders will not be sent.'}</div></div>
          <form method="post" action="/app/patients/${p.id}/optin"><input type="hidden" name="on" value="${p.opt_in ? '0' : '1'}"><button class="btn ${p.opt_in ? 'quiet' : 'primary'}" type="submit">${p.opt_in ? 'Withdraw consent' : 'Record consent'}</button></form></div>
        <div class="row"><a class="btn quiet" href="/app/patients/${p.id}/export.json">Download all data (JSON)</a></div>
        ${erasure ? html`<div class="callout">The patient asked for deletion. ${erasure.approved_at ? 'The owner approved it.' : 'Waiting for the owner to approve.'}
          ${!erasure.approved_at && req.staff.role === 'owner' ? html`<form method="post" action="/app/erasure/${erasure.id}/approve" style="margin-top:8px" data-confirm="Approve deleting this patient's data?"><button class="btn sm" type="submit">Approve deletion</button></form>` : ''}</div>` : ''}
        ${req.staff.can('delete') ? html`<details class="del"><summary class="btn sm danger">Erase patient data</summary><form method="post" action="/app/patients/${p.id}/erase" class="panel stack" data-confirm="Permanently erase ${p.name}'s personal data? This cannot be undone.">
          <p class="small">Removes name, phone, records, lab results and consent forms. Bills stay, without personal details.</p>
          <div class="field"><label for="er">Reason</label><input id="er" name="reason" required minlength="5" placeholder="Patient's deletion request"></div>
          <div class="field"><label for="ec">Type the patient's name to confirm</label><input id="ec" name="confirmName" required autocomplete="off"></div><button class="btn sm danger" type="submit">Erase permanently</button></form></details>` : ''}
      </div>
    </details>`;
}

function treatmentsTab(req, p) {
  const { clinic } = req.staff;
  const treatments = db.all('SELECT * FROM treatments WHERE patient_id = ? AND clinic_id = ? ORDER BY created_at DESC', p.id, clinic.id)
    .map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const focus = req.query.sitting ? db.get('SELECT s.*, t.name AS tname, t.total_sittings FROM sittings s JOIN treatments t ON t.id = s.treatment_id WHERE s.id = ? AND s.clinic_id = ? AND s.patient_id = ?', req.query.sitting, clinic.id, p.id) : null;
  const docs = D.dentists(clinic.id);
  const schedForm = (s) => html`<form method="post" action="/app/sittings/${s.id}/schedule" class="stack panel" style="margin-top:8px">${slotPicker({ dentist: '', date: 'date', time: 'time', idSuffix: s.id })}<div><button class="btn primary sm" type="submit">${s.scheduled_at ? 'Move sitting' : 'Schedule sitting'}</button></div></form>`;
  return html`${focus && focus.status !== 'done' ? html`<section class="panel focus" style="margin-bottom:16px"><h2>Set the next sitting</h2><p class="muted">${focus.tname}, sitting ${focus.seq} of ${focus.total_sittings}.${planAllows(clinic, 'retention') ? ` The patient is reminded ${clinic.reminder_days_before} days before.` : ' The patient is reminded the day before.'}</p>${schedForm(focus)}</section>` : ''}
    ${treatments.length ? treatments.map((t) => html`<div class="panel" style="margin-bottom:12px">
      <div class="row between"><div><h3>${t.name}</h3><div class="small muted">${t.total_sittings} sittings · ${rupees(t.fee_per_sitting)} per sitting</div></div><span class="row">${statusChip(t.status)}${deleteControl(req, 'treatment', t.id, 'this treatment')}</span></div>
      <div style="margin:12px 0">${track(t.sittings)}</div>
      <div class="tablewrap"><table><tbody>${t.sittings.map((s) => html`<tr><td class="mono">Sitting ${s.seq}</td><td>${statusChip(s.status)}</td><td>${s.scheduled_at ? showDateTime(s.scheduled_at) : html`<span class="muted">No date yet</span>`}</td>
        <td class="actions">${t.status === 'active' && s.status !== 'done' && s.id !== focus?.id ? html`<details class="inline-details"><summary class="btn sm">${s.scheduled_at ? 'Move' : 'Schedule'}</summary>${schedForm(s)}</details> ${confirmForm(`/app/sittings/${s.id}/done`, 'Mark done', 'Mark this sitting as done without a visit?', 'quiet sm')}` : ''}</td></tr>`)}</tbody></table></div>
      ${t.status === 'active' ? html`<div style="margin-top:10px">${confirmForm(`/app/treatments/${t.id}/abandon`, 'Stop this treatment', 'Stop reminders and mark this treatment as abandoned?', 'quiet sm')}</div>` : ''}</div>`)
      : empty('No treatments', 'Add a multi-sitting treatment below.')}
    <details class="panel" style="margin-top:12px" ${treatments.length ? '' : raw('open')}><summary>${icon('plus')} Start a treatment</summary>
      <form method="post" action="/app/patients/${p.id}/treatments" class="stack" style="margin-top:14px"><div class="form-grid">
        <div class="field"><label for="tn">Treatment</label><input id="tn" name="name" list="tlist" placeholder="Root canal" required><datalist id="tlist"><option>Root canal</option><option>Implant</option><option>Clear aligners</option><option>Crown and bridge</option><option>Orthodontic braces</option></datalist></div>
        <div class="field"><label for="ts">Number of sittings</label><input id="ts" name="totalSittings" type="number" min="1" max="24" value="3" required></div>
        <div class="field"><label for="tf">Fee per sitting (₹)</label><input id="tf" name="feePerSitting" type="number" min="0" step="50" value="0"><div class="hint">Used to estimate recovered revenue.</div></div>
        ${docs.length ? html`<div class="field"><label for="td">Dentist</label><select id="td" name="dentistId"><option value="">Any</option>${docs.map((d) => html`<option value="${d.id}" ${d.id === req.staff.user.id ? raw('selected') : ''}>${d.name}</option>`)}</select></div>` : ''}
      </div><div><button class="btn primary" type="submit">Start treatment</button></div></form></details>`;
}

function timelineTab(req, p) {
  const c = req.staff.clinic.id;
  const items = [
    ...db.all('SELECT * FROM appointments WHERE clinic_id = ? AND patient_id = ?', c, p.id).filter((a) => a.status !== 'no_show').map((a) => ({ at: a.starts_at, title: `Visit: ${a.reason || 'Visit'}`, tag: statusChip(a.status) })),
    ...db.all('SELECT * FROM patient_events WHERE clinic_id = ? AND patient_id = ?', c, p.id).map((e) => ({ at: e.created_at, title: 'No-show', note: e.note, tag: chip('No-show', 'alert'), del: deleteControl(req, 'event', e.id, 'this no-show entry') })),
    ...db.all('SELECT * FROM treatments WHERE clinic_id = ? AND patient_id = ?', c, p.id).map((t) => ({ at: t.created_at, title: `Treatment started: ${t.name}`, tag: statusChip(t.status) })),
    ...(req.staff.can('records_view') ? db.all('SELECT * FROM documents WHERE clinic_id = ? AND patient_id = ?', c, p.id).map((d) => ({ at: d.created_at, title: d.title, tag: chip(d.kind) })) : [])
  ].sort((a, b) => b.at.localeCompare(a.at));
  return items.length ? html`<ul class="list">${items.slice(0, 100).map((i) => html`<li><span><strong>${i.title}</strong><br><span class="small muted">${showDateTime(i.at)}${i.note ? ` · ${i.note}` : ''}</span></span><span class="row">${i.tag}${i.del || ''}</span></li>`)}</ul>` : empty('Nothing yet', 'Visits, no-shows, treatments and records appear here in order.');
}

const RENDER = { overview, treatments: treatmentsTab, records: (req, p) => recordsTab(req, p, 'notes'), rx: (req, p) => recordsTab(req, p, 'rx'), teeth: teethTab, lab: labTab, consent: consentTab, billing: billingTab };

/** If this patient is checked in or in the chair today, say so at the top and offer the next step. */
function visitBanner(req, p) {
  const { clinic, can } = req.staff; const t = req.t;
  const [from, to] = dayRange(localDate());
  const a = db.get("SELECT * FROM appointments WHERE clinic_id = ? AND patient_id = ? AND starts_at >= ? AND starts_at < ? AND status IN ('arrived','in_consult') ORDER BY starts_at LIMIT 1", clinic.id, p.id, from, to);
  if (!a || !can('appointments')) return '';
  const inChair = a.status === 'in_consult';
  return html`<section class="panel focus visit-banner"><div class="row between"><div><span class="label">${inChair ? t('Visit in progress') : t('Waiting at reception')}</span><p class="small muted" style="margin-top:2px">${a.reason || 'Visit'}</p></div>
    <div class="row">${inChair && can('clinical') ? html`<a class="btn sm" href="/app/patients/${p.id}?tab=records">${t('Add note')}</a><a class="btn sm" href="/app/patients/${p.id}?tab=teeth">${t('Dental chart')}</a><a class="btn sm" href="/app/patients/${p.id}?tab=rx">${t('Prescription')}</a>` : ''}
    <form method="post" action="/app/appointments/${a.id}/advance" class="inline-form"><input type="hidden" name="status" value="${inChair ? 'done' : 'in_consult'}"><button class="btn primary" type="submit">${inChair ? t('Finish visit') : t('Start consult')}</button></form></div></div></section>`;
}

router.get('/patients/:id', guard('patients'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const p = loadPatient(req);
  const tabs = tabsFor(req);
  const wanted = req.query.sitting ? 'treatments' : (req.query.tab === 'timeline' ? 'overview' : req.query.tab);
  const tab = tabs.find((x) => x[0] === wanted)?.[0] || 'overview';
  audit({ clinicId: clinic.id, ...actor(req), action: 'patient.view', entity: 'patient', entityId: p.id, meta: { tab } });
  const family = p.household_id ? db.all('SELECT id, name FROM patients WHERE clinic_id = ? AND household_id = ? AND id != ? AND deleted_at IS NULL', clinic.id, p.household_id, p.id) : [];
  const age = p.dob ? Math.floor((Date.now() - Date.parse(p.dob)) / (365.25 * 86400e3)) : null;
  res.send(staffPage(req, {
    title: p.name,
    body: html`<p class="small" style="margin-bottom:8px"><a href="/app/patients">← ${t('Patients')}</a></p>
      ${pageHead(p.name, html`<span class="mono">${p.phone}</span> · ${age != null ? `${age} yrs · ` : ''}${LANGS[p.lang]} · ${p.opt_in ? 'WhatsApp consent recorded' : 'No WhatsApp consent'} ${noShowBadge(D.noShowCount(clinic.id, p.id))}`,
      html`<a class="btn" href="tel:${p.phone}">${icon('phone')} ${t('Call')}</a>${req.staff.can('clinical') && tab !== 'teeth' ? html`<a class="btn" href="/app/patients/${p.id}?tab=teeth">${icon('tooth')} ${t('Tooth chart')}</a>` : ''}<a class="btn primary" href="/app/appointments?book=1&patient=${p.id}#book">${icon('plus')} ${t('Book a visit')}</a>`)}
      ${visitBanner(req, p)}
      ${family.length ? html`<p class="small muted" style="margin:-12px 0 14px">Household: ${family.map((f, i) => html`${i ? ', ' : ''}<a href="/app/patients/${f.id}">${f.name}</a>`)}</p>` : ''}
      <nav class="tabs" aria-label="Patient record">${tabs.map(([k, label]) => html`<a href="/app/patients/${p.id}?tab=${k}" ${k === tab ? raw('aria-current="page"') : ''}>${t(label)}</a>`)}</nav>
      ${RENDER[tab](req, p)}`
  }));
});

router.post('/patients/:id/optin', guard('patients'), (req, res) => {
  const p = loadPatient(req);
  D.setOptIn(req.staff.clinic, p, req.body.on === '1', 'front_desk', actor(req));
  res.flash(req.body.on === '1' ? 'Consent recorded.' : 'Consent withdrawn. No further WhatsApp messages will be sent.');
  res.redirect(`/app/patients/${p.id}`);
});
router.post('/patients/:id/send-booking-link', guard('patients'), async (req, res) => {
  const { clinic } = req.staff;
  const p = loadPatient(req);
  const r = await sendTemplate({ clinic, patient: p, template: 'booking_link', vars: { link: D.bookingLink(clinic) } });
  res.flash(r.sent ? 'Booking link sent.' : 'The message was not sent. Check consent, the template setting and the message log.', r.sent ? 'ok' : 'error');
  res.redirect(`/app/patients/${p.id}`);
});
router.get('/patients/:id/export.json', guard('patients'), (req, res) => {
  const p = loadPatient(req);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'patient.export', entity: 'patient', entityId: p.id });
  res.set({ 'Content-Disposition': `attachment; filename="patient-${p.id}.json"`, 'Cache-Control': 'no-store' }).json(D.exportPatient(req.staff.clinic, p.id));
});

/* ---------- treatments ---------- */
router.post('/patients/:id/treatments', guard('treatments'), (req, res) => {
  const p = loadPatient(req);
  const tid = D.createTreatment(req.staff.clinic, p, req.body, by(req));
  const first = db.get('SELECT id FROM sittings WHERE treatment_id = ? ORDER BY seq LIMIT 1', tid);
  res.flash('Treatment started. Set the date of the first sitting.');
  res.redirect(`/app/patients/${p.id}?tab=treatments&sitting=${first.id}`);
});
router.post('/sittings/:id/schedule', guard('treatments'), (req, res) => {
  if (!req.body.date || !req.body.time) throw new D.UserError('Choose a date and time.');
  D.scheduleSitting(req.staff.clinic, req.params.id, localToIso(req.body.date, req.body.time), by(req));
  const s = db.get('SELECT patient_id FROM sittings WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id);
  res.flash('Sitting scheduled. The patient will be reminded before it.');
  res.redirect(`/app/patients/${s.patient_id}?tab=treatments`);
});
router.post('/sittings/:id/done', guard('treatments'), (req, res) => {
  D.markSittingDone(req.staff.clinic, req.params.id, by(req));
  res.flash('Sitting marked done.');
  res.redirect(back(req, '/app/treatments'));
});
router.post('/treatments/:id/abandon', guard('treatments'), (req, res) => {
  const c = req.staff.clinic;
  db.tx(() => {
    const r = db.run("UPDATE treatments SET status = 'abandoned' WHERE id = ? AND clinic_id = ? AND status = 'active'", req.params.id, c.id);
    if (!r.changes) return;
    db.run("UPDATE appointments SET status = 'cancelled' WHERE clinic_id = ? AND status = 'booked' AND sitting_id IN (SELECT id FROM sittings WHERE treatment_id = ?)", c.id, req.params.id);
    db.run("UPDATE sittings SET status = 'missed' WHERE treatment_id = ? AND status IN ('scheduled','confirmed','no_reply','reschedule_requested','unscheduled')", req.params.id);
    db.run("UPDATE tasks SET resolved_at = ?, outcome = 'stopped' WHERE clinic_id = ? AND resolved_at IS NULL AND ref_type = 'sitting' AND ref_id IN (SELECT id FROM sittings WHERE treatment_id = ?)", nowIso(), c.id, req.params.id);
    audit({ clinicId: c.id, ...actor(req), action: 'treatment.abandon', entity: 'treatment', entityId: req.params.id });
  });
  res.flash('Treatment stopped.');
  res.redirect(back(req, '/app/treatments'));
});
router.post('/patients/:id/postop', guard('patients', 'retention'), (req, res) => {
  const p = loadPatient(req);
  D.createPostop(req.staff.clinic, p, req.body.procedure, nowIso(), by(req));
  res.flash(`Check-in scheduled for ${req.staff.clinic.postop_hours} hours from now.`);
  res.redirect(`/app/patients/${p.id}`);
});

router.get('/treatments', guard('treatments'), (req, res) => {
  const { clinic } = req.staff; const tr = req.t;
  const filter = ['active', 'unscheduled', 'completed', 'abandoned'].includes(req.query.filter) ? req.query.filter : 'active';
  let rows = db.all(
    `SELECT t.*, p.name AS pname FROM treatments t JOIN patients p ON p.id = t.patient_id WHERE t.clinic_id = ? AND p.deleted_at IS NULL
     AND t.status = ? ORDER BY t.created_at DESC LIMIT 300`, clinic.id, filter === 'unscheduled' ? 'active' : filter);
  rows = rows.map((t) => ({ ...t, sittings: db.all('SELECT * FROM sittings WHERE treatment_id = ? ORDER BY seq', t.id) }));
  const nextOf = (t) => t.sittings.find((s) => s.status !== 'done');
  if (filter === 'unscheduled') rows = rows.filter((t) => { const n = nextOf(t); return n && !['scheduled', 'confirmed', 'no_reply', 'reschedule_requested'].includes(n.status); });
  const tab = (k, l) => html`<a href="/app/treatments?filter=${k}" ${filter === k ? raw('aria-current="page"') : ''}>${l}</a>`;
  res.send(staffPage(req, {
    title: tr('Treatments'),
    body: html`${pageHead('Treatment tracker', 'Every multi-sitting treatment and where it stands. Red marks are patients slipping away.')}${req.staff.can('reports') ? reportsSubNav(req) : dailySubNav(req)}
      <nav class="tabs" aria-label="Filter">${tab('active', 'Active')}${tab('unscheduled', 'Needs a date')}${tab('completed', 'Completed')}${tab('abandoned', 'Abandoned')}</nav>
      ${rows.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Patient</th><th>Treatment</th><th>Progress</th><th>Next sitting</th><th></th></tr></thead><tbody>
        ${rows.map((t) => { const n = nextOf(t); return html`<tr><td data-th="Patient"><a class="name" href="/app/patients/${t.patient_id}?tab=treatments">${t.pname}</a></td><td data-th="Treatment">${t.name}</td><td data-th="Progress">${track(t.sittings)}</td>
          <td data-th="Next">${n ? (n.scheduled_at ? html`${showDateTime(n.scheduled_at)} ${statusChip(n.status)}` : html`<span class="muted">Not scheduled</span>`) : html`<span class="muted">All done</span>`}</td>
          <td class="actions">${n && !n.scheduled_at && t.status === 'active' ? html`<a class="btn sm primary" href="/app/patients/${t.patient_id}?sitting=${n.id}">Set date</a>` : ''}</td></tr>`; })}</tbody></table></div>`
        : empty('Nothing here', filter === 'unscheduled' ? 'Every active treatment has an upcoming sitting.' : 'No treatments in this view.')}`
  }));
});
