import { Router } from 'express';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, TASK_LABEL, TASK_KIND, planAllows, dailySubNav } from '../views/layout.js';
import { slotPicker, patientSelect, hiddenAdvance, confirmForm, noShowForm, deleteControl } from '../views/components.js';
import { calendarCard } from '../views/bento.js';
import { localDate, localToIso, addDaysDate, showTime, showDateTime, showLocalDate, nowIso } from '../lib/dates.js';
import { noShowBadge } from './app-today.js';
import { by, back, dayRange } from './util.js';
import { actor } from '../lib/audit.js';
import { sendTemplate } from '../lib/whatsapp/index.js';
import { approveErasure } from '../services/deletion.js';

export const router = Router();

/* ---------- Queue console ---------- */
router.get('/queue', guard('queue'), (req, res) => {
  const { clinic, prefs } = req.staff; const t = req.t;
  const [from, to] = dayRange(localDate());
  const appts = db.all(
    `SELECT a.*, p.name AS pname, s.seq, t.total_sittings, (SELECT COUNT(*) FROM patient_events e WHERE e.patient_id = a.patient_id AND e.kind = 'no_show') AS no_shows
     FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN sittings s ON s.id = a.sitting_id LEFT JOIN treatments t ON t.id = s.treatment_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? AND a.status IN ('booked','arrived','in_consult','done','no_show') ORDER BY a.arrived_at, a.starts_at`, clinic.id, from, to);
  const col = (status) => appts.filter((a) => a.status === status);
  const view = ['board', 'list'].includes(req.query.view) ? req.query.view : prefs.queueView === 'list' ? 'list' : 'board';
  const actions = (a) => a.status === 'booked' ? html`${hiddenAdvance(a.id, 'arrived', t('Arrived'), 'primary')} ${noShowForm(a.id, D.NO_SHOW_REASONS, t)}`
    : a.status === 'arrived' ? html`${hiddenAdvance(a.id, 'in_consult', t('Start consult'), 'primary')} ${noShowForm(a.id, D.NO_SHOW_REASONS, t)}`
      : a.status === 'in_consult' ? hiddenAdvance(a.id, 'done', t('Finish visit'), 'primary') : html`<a class="btn sm quiet" href="/app/patients/${a.patient_id}">${t('Record')}</a>`;
  // Cards that still have a next step can be dragged to it. The buttons do the same without dragging.
  const moves = (a) => (D.QUEUE_FLOW[a.status] || []).filter((s) => s !== 'cancelled');
  const card = (a) => html`<div class="qcard ${moves(a).length ? 'draggable' : ''}" data-id="${a.id}" data-name="${a.pname}" data-from="${a.status}" data-moves="${moves(a).join(' ')}"><div><b>${a.pname}</b> ${noShowBadge(a.no_shows)}<div class="small muted">${showTime(a.starts_at)} · ${a.reason || 'Visit'}</div></div><div class="row">${actions(a)}</div></div>`;
  const columns = [['booked', 'Expected'], ['arrived', 'Waiting'], ['in_consult', 'In consult'], ['done', 'Done']];
  const colEmpty = { booked: 'No expected visits', arrived: 'No patients waiting', in_consult: 'No consults in progress', done: 'No finished visits yet' };
  const nextUp = col('arrived')[0];
  res.send(staffPage(req, {
    title: t('Queue'),
    body: html`${pageHead(t('Queue'), 'Move patients through the clinic. The next patient gets a "you are next" WhatsApp message when a consult starts.',
      nextUp ? html`<form method="post" action="/app/appointments/${nextUp.id}/advance"><input type="hidden" name="status" value="in_consult"><button class="btn primary" type="submit">Call next: ${nextUp.pname}</button></form>` : '')}${dailySubNav(req)}
      <div class="row between" style="margin-bottom:12px"><nav class="seg" aria-label="View"><a href="/app/queue?view=board" ${view === 'board' ? raw('aria-current="page"') : ''}>${t('Board')}</a><a href="/app/queue?view=list" ${view === 'list' ? raw('aria-current="page"') : ''}>${t('List')}</a></nav>
        ${col('no_show').length ? html`<span class="small muted">${col('no_show').length} marked no-show today</span>` : ''}</div>
      <div data-refresh="30" data-alert-count="${col('arrived').length}" data-alert-key="queue" data-sound="${prefs.sound ? '1' : '0'}">
      ${view === 'board' ? html`<div class="qtabs" role="tablist" data-qtabs>${columns.map(([k, label], i) => html`<button type="button" role="tab" data-col="${k}" aria-selected="${i === 1 ? 'true' : 'false'}">${t(label)} <span class="mono">${col(k).length}</span></button>`)}</div>
        <div class="queue">${columns.map(([k, label], i) => html`<section class="qcol ${i === 1 ? 'on' : ''}" data-col="${k}" data-drop="${k}" data-label="${t(label)}" aria-label="${t(label)}"><h3>${t(label)} <span class="mono">${col(k).length}</span></h3>${col(k).length ? col(k).map(card) : html`<p class="qempty muted small">${t(colEmpty[k])}</p>`}</section>`)}</div>
        <div class="qnoshow" data-drop="no_show" data-label="${t('No-show')}">Drop here to mark as ${t('No-show').toLowerCase()}</div>
        <p class="hint">Drag a patient to the next step, or use the buttons. On a touch screen, press and hold a card first.</p>`
      : appts.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>${t('Time')}</th><th>${t('Patient')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>${appts.map((a) => html`<tr><td class="mono num" data-th="${t('Time')}">${showTime(a.starts_at)}</td><td data-th="${t('Patient')}"><a class="name" href="/app/patients/${a.patient_id}">${a.pname}</a> ${noShowBadge(a.no_shows)}</td><td data-th="${t('Status')}">${statusChip(a.status, t)}</td><td class="actions">${actions(a)}</td></tr>`)}</tbody></table></div>` : empty(t('No appointments today'), '')}
      </div>
      ${view === 'board' ? moveDialog(t) : ''}`
  }));
});

/** Confirmation for a dragged card. app.js fills in the patient and the move. */
const moveDialog = (t) => html`<div data-qtoast class="qtoast" role="status" hidden></div>
  <dialog class="qdialog" data-qdialog aria-labelledby="qd-title"><form method="post" class="stack">
    <h2 id="qd-title">${t('Confirm move')}</h2><p data-qd-text></p><p class="small muted" data-qd-note></p>
    <input type="hidden" name="status">
    <div class="field" data-qd-reason hidden><label for="qd-reason">${t('Reason')} <span class="opt">optional</span></label><select id="qd-reason" name="reason">${D.NO_SHOW_REASONS.map((r, i) => html`<option value="${i ? r : ''}">${r}</option>`)}</select></div>
    <div class="row between"><button type="button" class="btn quiet" data-qd-cancel>${t('Cancel')}</button><button type="submit" class="btn primary" data-qd-ok>${t('Confirm')}</button></div></form></dialog>`;

router.post('/appointments/:id/advance', guard('queue'), async (req, res) => {
  const { clinic } = req.staff;
  const appt = db.get('SELECT * FROM appointments WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!appt) throw new D.UserError('Appointment not found.', 404);
  const status = String(req.body.status);
  const result = D.advanceAppointment(clinic, appt.id, status, by(req), { reason: req.body.reason });
  if (status === 'in_consult') {
    const [from, to] = dayRange(localDate());
    const next = db.get(`SELECT p.*, a.id AS appt_id FROM appointments a JOIN patients p ON p.id = a.patient_id
      WHERE a.clinic_id = ? AND a.status = 'arrived' AND a.id != ? AND a.starts_at >= ? AND a.starts_at < ? ORDER BY a.arrived_at LIMIT 1`, clinic.id, appt.id, from, to);
    if (next) await sendTemplate({ clinic, patient: next, template: 'queue_next', dedupeKey: `next:${next.appt_id}`, ref: { type: 'appointment', id: next.appt_id } });
  }
  if (status === 'no_show') res.flash('No-show recorded on the patient\'s timeline.');
  if (status === 'done' && result.nextSitting) {
    res.flash('Visit finished. Set the date of the next sitting while the patient is in the chair.');
    return res.redirect(`/app/patients/${appt.patient_id}?tab=treatments&sitting=${result.nextSitting.id}`);
  }
  // Starting a consult takes the dentist straight to the patient's record.
  if (status === 'in_consult' && req.staff.can('clinical')) return res.redirect(`/app/patients/${appt.patient_id}`);
  res.redirect(back(req, '/app'));
});

/* ---------- Call today ---------- */
router.get('/calls', guard('calls', 'retention'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const all = D.openTasks(clinic.id);
  const tab = ['all', 'no_show', 'no_reply', 'reschedule', 'lapsed_recall', 'postop_flag', 'enquiry'].includes(req.query.kind) ? req.query.kind : 'all';
  const tasks = tab === 'all' ? all : all.filter((x) => x.kind === tab);
  const count = (k) => all.filter((x) => x.kind === k).length;
  const tabLink = (k, label, n) => html`<a href="/app/calls?kind=${k}" ${tab === k ? raw('aria-current="page"') : ''}>${t(label)} <span class="mono muted">${n}</span></a>`;
  const outcomeBtn = (x, outcome, label, cls = 'quiet') => html`<form method="post" action="/app/calls/${x.id}/resolve" class="inline-form"><input type="hidden" name="outcome" value="${outcome}"><button class="btn sm ${cls}" type="submit">${t(label)}</button></form>`;
  res.send(staffPage(req, {
    title: t('Call today'),
    body: html`${pageHead(t('Call today'), 'Only the exceptions: patients who did not reply, asked to reschedule, lapsed, or reported pain after a procedure.')}${dailySubNav(req)}
      <nav class="tabs" aria-label="Filter">${tabLink('all', 'All', all.length)}${tabLink('postop_flag', 'Post-op flags', count('postop_flag'))}${tabLink('enquiry', 'Questions', count('enquiry'))}${tabLink('no_show', 'No-show', count('no_show'))}${tabLink('no_reply', 'No reply', count('no_reply'))}${tabLink('reschedule', 'Reschedule', count('reschedule'))}${tabLink('lapsed_recall', 'Lapsed', count('lapsed_recall'))}</nav>
      ${tasks.length ? html`<div class="list">${tasks.map((x) => html`<div class="call-card ${x.kind === 'postop_flag' ? 'urgent' : ''}">
        <div><div class="who"><a class="name" href="/app/patients/${x.patient_id}">${x.patient_name}</a> ${chip(t(TASK_LABEL[x.kind]), TASK_KIND[x.kind])} ${x.opt_in ? '' : chip(t('No WhatsApp consent'), 'warn')}</div>
          <div class="why">${x.note}</div><div class="small muted mono">${x.patient_phone} · opened ${showDateTime(x.created_at)}</div></div>
        <div class="row"><a class="btn sm primary" href="tel:${x.patient_phone}">${icon('phone')} ${t('Call')}</a>
          ${x.ref_type === 'sitting' ? html`<a class="btn sm" href="/app/patients/${x.patient_id}?tab=treatments&sitting=${x.ref_id}">${t('Reschedule')}</a>` : html`<a class="btn sm" href="/app/patients/${x.patient_id}">${t('Open record')}</a>`}
          ${x.kind === 'erasure_request' ? '' : [outcomeBtn(x, 'reached', 'Reached'), outcomeBtn(x, 'no_answer', 'No answer'), outcomeBtn(x, 'not_needed', 'Close')]}</div></div>`)}</div>`
        : empty(t('Nobody to call'), 'All clear. New items appear here when a reminder gets no reply.')}`
  }));
});
router.post('/calls/:id/resolve', guard('calls'), (req, res) => {
  const task = db.get('SELECT kind FROM tasks WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id);
  if (task?.kind === 'erasure_request') throw new D.UserError('A deletion request closes when the admin erases the patient.');
  const outcome = ['reached', 'no_answer', 'not_needed'].includes(req.body.outcome) ? req.body.outcome : 'called';
  if (outcome === 'no_answer') {
    // Keep it open so it is tried again, but note the attempt.
    db.run("UPDATE tasks SET note = note || ' (no answer ' || ? || ')' WHERE id = ? AND clinic_id = ? AND resolved_at IS NULL", showDateTime(nowIso()), req.params.id, req.staff.clinic.id);
    res.flash('Noted. It stays on the list for another try.');
    return res.redirect('/app/calls');
  }
  D.resolveTask(req.staff.clinic.id, req.params.id, outcome, actor(req));
  res.flash('Done.');
  res.redirect(back(req, '/app/calls'));
});
router.post('/erasure/:id/approve', guard('settings'), (req, res) => {
  if (req.staff.role !== 'owner') throw new D.UserError('Only the clinic owner can approve a deletion request.', 403);
  approveErasure(req.staff.clinic, req.params.id, req.staff.user.id, by(req));
  res.flash('Approved. The clinic admin can now erase the patient.');
  res.redirect(back(req, '/app'));
});

/* ---------- Appointments ---------- */
router.get('/appointments', guard('appointments'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') && !Number.isNaN(Date.parse(req.query.date)) ? req.query.date : localDate();
  const [from, to] = dayRange(date);
  const appts = db.all(
    `SELECT a.*, p.name AS pname, p.phone, u.name AS dname FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN users u ON u.id = a.dentist_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? ORDER BY a.starts_at`, clinic.id, from, to);
  const patients = db.all('SELECT id, name, phone FROM patients WHERE clinic_id = ? AND deleted_at IS NULL ORDER BY name LIMIT 1500', clinic.id);
  const docs = D.dentists(clinic.id);
  res.send(staffPage(req, {
    title: 'Appointments',
    body: html`${pageHead('Appointments', showLocalDate(date),
      html`<a class="btn" href="/app/appointments?date=${addDaysDate(date, -1)}">Previous</a><a class="btn" href="/app/appointments">Today</a><a class="btn" href="/app/appointments?date=${addDaysDate(date, 1)}">Next</a><a class="btn primary" href="#book">${icon('plus')} Book</a>`)}${dailySubNav(req)}
      <div class="role-split">
        <div class="stack">
          ${appts.length ? html`<div class="tablewrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Reason</th><th>Dentist</th><th>Status</th><th></th></tr></thead><tbody>
            ${appts.map((a) => html`<tr><td class="mono num">${showTime(a.starts_at)}</td><td><a class="name" href="/app/patients/${a.patient_id}">${a.pname}</a><div class="small muted mono">${a.phone}</div></td><td>${a.reason || ''}</td><td>${a.dname || ''}</td><td>${statusChip(a.status)}${a.no_show_reason ? html`<div class="small muted">${a.no_show_reason}</div>` : ''}</td>
              <td class="actions">${a.status === 'booked' ? html`${confirmForm(`/app/appointments/${a.id}/cancel`, 'Cancel', 'Cancel this appointment?', 'quiet sm')} ${a.starts_at < nowIso() ? noShowForm(a.id, D.NO_SHOW_REASONS) : ''}` : ''} ${deleteControl(req, 'appointment', a.id, 'this appointment')}</td></tr>`)}</tbody></table></div>`
            : empty('No appointments on this day', 'Use the form below to book one.')}
          <section class="section" id="book"><header><h2>Book an appointment</h2></header>
            <form method="post" action="/app/appointments" class="panel stack">
              <div class="form-grid"><div class="field"><label for="patientId">Patient</label>${patientSelect(patients, 'patientId', req.query.patient || '')}<div class="hint">New patient? <a href="/app/patients">Add them first</a>.</div></div>
                <div class="field"><label for="reason">Reason <span class="opt">optional</span></label><input id="reason" name="reason" placeholder="Check-up"></div></div>
              ${docs.length > 1 ? html`<div class="field"><label for="dentist">Dentist</label><select id="dentist" name="dentistId"><option value="">Any available</option>${docs.map((d) => html`<option value="${d.id}">${d.name}</option>`)}</select></div>` : ''}
              ${slotPicker({ dentist: '' })}
              <div><button class="btn primary" type="submit">Book and send confirmation</button></div>
            </form></section>
        </div>
        <aside class="stack">${calendarCard(clinic.id)}</aside>
      </div>`
  }));
});
router.post('/appointments', guard('appointments'), async (req, res) => {
  const { clinic } = req.staff;
  const patient = D.getPatient(clinic.id, req.body.patientId);
  if (!patient) throw new D.UserError('Choose a patient.');
  if (!req.body.date || !req.body.time) throw new D.UserError('Choose a date and time.');
  await D.bookAndConfirm(clinic, patient, { startsAt: localToIso(req.body.date, req.body.time), reason: req.body.reason || null, dentistId: req.body.dentistId || null }, by(req));
  res.flash(`Booked ${patient.name}.`);
  res.redirect(`/app/appointments?date=${req.body.date}`);
});
router.post('/appointments/:id/cancel', guard('appointments'), (req, res) => {
  D.cancelAppointment(req.staff.clinic, req.params.id, by(req));
  res.flash('Appointment cancelled.');
  res.redirect(back(req, '/app/appointments'));
});

router.get('/api/slots', guard('appointments'), (req, res) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ slots: [] });
  res.json({ slots: D.availableSlots(req.staff.clinic, date, req.query.dentist || null, '1970-01-01T00:00:00Z').map((s) => ({ time: s.label })) });
});
