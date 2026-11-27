import { Router } from 'express';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, TASK_LABEL, TASK_KIND } from '../views/layout.js';
import { slotPicker, patientSelect, hiddenAdvance, confirmForm } from '../views/components.js';
import { localDate, localToIso, addDaysDate, showTime, showDateTime, showLocalDate, nowIso } from '../lib/dates.js';
import { actor } from '../lib/audit.js';
import { sendTemplate } from '../lib/whatsapp/index.js';

export const router = Router();
const by = (req) => ({ actor: actor(req), source: 'front_desk' });
const dayRange = (date) => [localToIso(date, '00:00'), localToIso(addDaysDate(date, 1), '00:00')];

/* ---------- Today ---------- */
router.get('/', guard('appointments'), (req, res) => {
  const { clinic, role } = req.staff;
  const today = localDate();
  const [from, to] = dayRange(today);
  const appts = db.all(
    `SELECT a.*, p.name AS pname, p.phone, s.status AS sitting_status, s.seq, t.total_sittings
     FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN sittings s ON s.id = a.sitting_id LEFT JOIN treatments t ON t.id = s.treatment_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? AND a.status != 'cancelled' ORDER BY a.starts_at`, clinic.id, from, to);
  const waiting = appts.filter((a) => a.status === 'arrived').length;
  const tasks = D.openTasks(clinic.id);
  const monthStart = `${today.slice(0, 7)}-01T00:00:00Z`;
  const rep = D.report(clinic.id, monthStart);
  const health = D.dataHealth(clinic.id);
  const patientsCount = db.get('SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL', clinic.id).n;
  const hasDentist = D.dentists(clinic.id).length > 0;
  const setup = [
    [hasDentist, 'Add your dentist\'s qualification and State Dental Council number', '/app/team'],
    [patientsCount > 0, 'Add your first patient, or import your list', '/app/patients'],
    [db.get('SELECT COUNT(*) AS n FROM treatments WHERE clinic_id = ?', clinic.id).n > 0, 'Start a multi-sitting treatment so reminders have something to run on', '/app/patients'],
    [!!clinic.address, 'Set your address and opening hours', '/app/settings']
  ];
  const setupDone = setup.every((s) => s[0]);

  res.send(staffPage(req, {
    title: 'Today',
    body: html`${pageHead('Today', new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full' }).format(new Date()),
        html`<a class="btn primary" href="/app/appointments?book=1">${icon('plus')} New appointment</a><a class="btn" href="/app/patients">${icon('users')} Find patient</a>`)}
      ${!setupDone && role === 'owner' ? html`<section class="panel" style="margin-bottom:22px"><h2>Finish setting up</h2><ul class="checklist">${setup.map(([ok, label, href]) => html`<li class="${ok ? 'yes' : 'no'}"><span class="mark">${ok ? '✓' : '·'}</span><span>${ok ? label : html`<a href="${href}">${label}</a>`}</span></li>`)}</ul></section>` : ''}
      <div class="stats" aria-label="Today at a glance">
        <div class="stat"><span class="label">Appointments</span><b>${appts.length}</b><small>${appts.filter((a) => a.status === 'done').length} done</small></div>
        <div class="stat ${waiting ? 'hot' : ''}"><span class="label">Waiting now</span><b>${waiting}</b><small>${waiting ? 'In the waiting room' : 'Nobody waiting'}</small></div>
        <div class="stat ${tasks.length ? 'hot' : ''}"><span class="label">Call today</span><b>${tasks.length}</b><small>${tasks.filter((t) => t.kind === 'postop_flag').length} post-op flags</small></div>
        <div class="stat good"><span class="label">Recovered this month</span><b>${rupees(rep.revenue)}</b><small>${rep.sittingsRecovered} sittings, ${rep.recallsConverted} recalls</small></div>
      </div>
      ${role === 'owner' && !health.ok ? html`<div class="callout" style="margin-top:18px"><strong>Data health.</strong> ${health.unscheduled} of ${health.activeTreatments} active treatments have no upcoming sitting, so reminders cannot run for them. <a href="/app/treatments?filter=unscheduled">Review them</a>.</div>` : ''}

      <section class="section"><header><h2>Schedule</h2><a href="/app/queue">Open queue</a></header>
        ${appts.length ? html`<div class="tablewrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>
          ${appts.map((a) => html`<tr><td class="mono num">${showTime(a.starts_at)}</td>
            <td><a class="name" href="/app/patients/${a.patient_id}">${a.pname}</a></td>
            <td>${a.reason || ''} ${a.sitting_status && a.sitting_status !== 'done' ? statusChip(a.sitting_status) : ''}</td>
            <td>${statusChip(a.status)}</td>
            <td class="actions">${a.status === 'booked' ? hiddenAdvance(a.id, 'arrived', 'Arrived') : a.status === 'arrived' ? hiddenAdvance(a.id, 'in_consult', 'Start consult') : a.status === 'in_consult' ? hiddenAdvance(a.id, 'done', 'Finish', 'primary') : ''}</td></tr>`)}
        </tbody></table></div>` : empty('No appointments today', html`Book one from the <a href="/app/appointments?book=1">appointments page</a> or from a patient's record.`)}
      </section>

      <section class="section"><header><h2>Call today</h2><a href="/app/calls">See all ${tasks.length}</a></header>
        ${tasks.length ? html`<div class="list">${tasks.slice(0, 5).map((t) => html`<div class="call-card ${t.kind === 'postop_flag' ? 'urgent' : ''}"><div><div class="who"><a class="name" href="/app/patients/${t.patient_id}">${t.patient_name}</a> ${chip(TASK_LABEL[t.kind], TASK_KIND[t.kind])}</div><div class="why">${t.note}</div></div><a class="btn sm" href="tel:${t.patient_phone}">${icon('phone')} ${t.patient_phone}</a></div>`)}</div>`
          : empty('Nobody to call', 'Every reminder has a reply, a confirmed slot or a completed visit.')}
      </section>`
  }));
});

/* ---------- Queue console ---------- */
router.get('/queue', guard('queue'), (req, res) => {
  const { clinic } = req.staff;
  const [from, to] = dayRange(localDate());
  const appts = db.all(
    `SELECT a.*, p.name AS pname, s.seq, t.total_sittings FROM appointments a JOIN patients p ON p.id = a.patient_id
     LEFT JOIN sittings s ON s.id = a.sitting_id LEFT JOIN treatments t ON t.id = s.treatment_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? AND a.status IN ('booked','arrived','in_consult','done','no_show') ORDER BY a.arrived_at, a.starts_at`, clinic.id, from, to);
  const col = (status) => appts.filter((a) => a.status === status);
  const card = (a, actions) => html`<div class="qcard"><div><b>${a.pname}</b><div class="small muted">${showTime(a.starts_at)} · ${a.reason || 'Visit'}</div></div><div class="row">${actions}</div></div>`;
  const nextUp = col('arrived')[0];
  res.send(staffPage(req, {
    title: 'Queue',
    body: html`${pageHead('Queue', 'Move patients through the clinic. The next patient gets a "you are next" WhatsApp message when a consult starts.',
      nextUp ? html`<form method="post" action="/app/appointments/${nextUp.id}/advance"><input type="hidden" name="status" value="in_consult"><button class="btn primary" type="submit">Call next: ${nextUp.pname}</button></form>` : '')}
      <div class="queue" data-refresh="30">
        <section class="qcol" aria-label="Booked"><h3>Expected <span class="mono">${col('booked').length}</span></h3>${col('booked').map((a) => card(a, [hiddenAdvance(a.id, 'arrived', 'Arrived', 'primary'), hiddenAdvance(a.id, 'no_show', 'No-show', 'quiet')])) }</section>
        <section class="qcol" aria-label="Waiting"><h3>Waiting <span class="mono">${col('arrived').length}</span></h3>${col('arrived').map((a) => card(a, hiddenAdvance(a.id, 'in_consult', 'Start consult', 'primary')))}</section>
        <section class="qcol" aria-label="In consult"><h3>In consult <span class="mono">${col('in_consult').length}</span></h3>${col('in_consult').map((a) => card(a, hiddenAdvance(a.id, 'done', 'Finish visit', 'primary')))}</section>
        <section class="qcol" aria-label="Done"><h3>Done <span class="mono">${col('done').length}</span></h3>${col('done').map((a) => card(a, html`<a class="btn sm quiet" href="/app/patients/${a.patient_id}">Record</a>`))}</section>
      </div>`
  }));
});

router.post('/appointments/:id/advance', guard('queue'), async (req, res) => {
  const { clinic } = req.staff;
  const appt = db.get('SELECT * FROM appointments WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!appt) throw new D.UserError('Appointment not found.', 404);
  const status = String(req.body.status);
  const result = D.advanceAppointment(clinic, appt.id, status, by(req));
  if (status === 'in_consult') {
    const next = db.get(`SELECT a.*, p.* , a.id AS appt_id FROM appointments a JOIN patients p ON p.id = a.patient_id
      WHERE a.clinic_id = ? AND a.status = 'arrived' AND a.id != ? ORDER BY a.arrived_at LIMIT 1`, clinic.id, appt.id);
    if (next) await sendTemplate({ clinic, patient: { ...next, id: next.patient_id }, template: 'queue_next', dedupeKey: `next:${next.appt_id}`, ref: { type: 'appointment', id: next.appt_id } });
  }
  if (status === 'done' && result.nextSitting) {
    res.flash('Visit finished. Set the date of the next sitting while the patient is in the chair.');
    return res.redirect(`/app/patients/${appt.patient_id}?sitting=${result.nextSitting.id}`);
  }
  res.redirect(D_back(req));
});
const D_back = (req) => { try { const u = new URL(req.get('referer') || ''); return u.host === req.get('host') ? u.pathname + u.search : '/app'; } catch { return '/app'; } };

/* ---------- Call today ---------- */
router.get('/calls', guard('calls'), (req, res) => {
  const { clinic } = req.staff;
  const all = D.openTasks(clinic.id);
  const tab = ['all', 'no_reply', 'reschedule', 'lapsed_recall', 'postop_flag'].includes(req.query.kind) ? req.query.kind : 'all';
  const tasks = tab === 'all' ? all : all.filter((t) => t.kind === tab);
  const count = (k) => all.filter((t) => t.kind === k).length;
  const tabLink = (k, label, n) => html`<a href="/app/calls?kind=${k}" ${tab === k ? raw('aria-current="page"') : ''}>${label} <span class="mono muted">${n}</span></a>`;
  const outcomeBtn = (t, outcome, label, cls = 'quiet') => html`<form method="post" action="/app/calls/${t.id}/resolve" class="inline-form"><input type="hidden" name="outcome" value="${outcome}"><button class="btn sm ${cls}" type="submit">${label}</button></form>`;
  res.send(staffPage(req, {
    title: 'Call today',
    body: html`${pageHead('Call today', 'Only the exceptions: patients who did not reply, asked to reschedule, lapsed, or reported pain after a procedure.')}
      <nav class="tabs" aria-label="Filter">${tabLink('all', 'All', all.length)}${tabLink('postop_flag', 'Post-op flags', count('postop_flag'))}${tabLink('no_reply', 'No reply', count('no_reply'))}${tabLink('reschedule', 'Reschedule', count('reschedule'))}${tabLink('lapsed_recall', 'Lapsed', count('lapsed_recall'))}</nav>
      ${tasks.length ? html`<div class="list">${tasks.map((t) => html`<div class="call-card ${t.kind === 'postop_flag' ? 'urgent' : ''}">
        <div><div class="who"><a class="name" href="/app/patients/${t.patient_id}">${t.patient_name}</a> ${chip(TASK_LABEL[t.kind], TASK_KIND[t.kind])} ${t.opt_in ? '' : chip('No WhatsApp consent', 'warn')}</div>
          <div class="why">${t.note}</div><div class="small muted mono">${t.patient_phone} · opened ${showDateTime(t.created_at)}</div></div>
        <div class="row"><a class="btn sm primary" href="tel:${t.patient_phone}">${icon('phone')} Call</a>
          ${t.ref_type === 'sitting' ? html`<a class="btn sm" href="/app/patients/${t.patient_id}?sitting=${t.ref_id}">Reschedule</a>` : html`<a class="btn sm" href="/app/patients/${t.patient_id}">Open record</a>`}
          ${outcomeBtn(t, 'reached', 'Reached')}${outcomeBtn(t, 'no_answer', 'No answer')}${outcomeBtn(t, 'not_needed', 'Close')}</div></div>`)}</div>`
        : empty('Nobody to call', 'All clear. New items appear here when a reminder gets no reply.')}`
  }));
});
router.post('/calls/:id/resolve', guard('calls'), (req, res) => {
  const outcome = ['reached', 'no_answer', 'not_needed'].includes(req.body.outcome) ? req.body.outcome : 'called';
  if (outcome === 'no_answer') {
    // Keep it open so it is tried again, but note the attempt.
    db.run("UPDATE tasks SET note = note || ' (no answer ' || ? || ')' WHERE id = ? AND clinic_id = ? AND resolved_at IS NULL", showDateTime(nowIso()), req.params.id, req.staff.clinic.id);
    res.flash('Noted. It stays on the list for another try.');
    return res.redirect('/app/calls');
  }
  D.resolveTask(req.staff.clinic.id, req.params.id, outcome, actor(req));
  res.flash('Done.');
  res.redirect(D_back(req));
});

/* ---------- Appointments ---------- */
router.get('/appointments', guard('appointments'), (req, res) => {
  const { clinic } = req.staff;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : localDate();
  const [from, to] = dayRange(date);
  const appts = db.all(
    `SELECT a.*, p.name AS pname, p.phone, u.name AS dname FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN users u ON u.id = a.dentist_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? ORDER BY a.starts_at`, clinic.id, from, to);
  const patients = db.all('SELECT id, name, phone FROM patients WHERE clinic_id = ? AND deleted_at IS NULL ORDER BY name LIMIT 1500', clinic.id);
  const docs = D.dentists(clinic.id);
  res.send(staffPage(req, {
    title: 'Appointments',
    body: html`${pageHead('Appointments', showLocalDate(date),
      html`<a class="btn" href="/app/appointments?date=${addDaysDate(date, -1)}">Previous</a><a class="btn" href="/app/appointments">Today</a><a class="btn" href="/app/appointments?date=${addDaysDate(date, 1)}">Next</a>`)}
      ${appts.length ? html`<div class="tablewrap"><table><thead><tr><th>Time</th><th>Patient</th><th>Reason</th><th>Dentist</th><th>Status</th><th></th></tr></thead><tbody>
        ${appts.map((a) => html`<tr><td class="mono num">${showTime(a.starts_at)}</td><td><a class="name" href="/app/patients/${a.patient_id}">${a.pname}</a><div class="small muted mono">${a.phone}</div></td><td>${a.reason || ''}</td><td>${a.dname || ''}</td><td>${statusChip(a.status)}</td>
          <td class="actions">${a.status === 'booked' ? confirmForm(`/app/appointments/${a.id}/cancel`, 'Cancel', 'Cancel this appointment?', 'quiet sm') : ''}</td></tr>`)}</tbody></table></div>`
        : empty('No appointments on this day', 'Use the form below to book one.')}
      <section class="section" id="book"><header><h2>Book an appointment</h2></header>
        <form method="post" action="/app/appointments" class="panel stack">
          <div class="form-grid"><div class="field"><label for="patientId">Patient</label>${patientSelect(patients)}<div class="hint">New patient? <a href="/app/patients">Add them first</a>.</div></div>
            <div class="field"><label for="reason">Reason <span class="opt">optional</span></label><input id="reason" name="reason" placeholder="Check-up"></div></div>
          ${docs.length > 1 ? html`<div class="field"><label for="dentist">Dentist</label><select id="dentist" name="dentistId"><option value="">Any available</option>${docs.map((d) => html`<option value="${d.id}">${d.name}</option>`)}</select></div>` : ''}
          ${slotPicker({ dentist: '' })}
          <div><button class="btn primary" type="submit">Book and send confirmation</button></div>
        </form></section>`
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
  res.redirect(D_back(req));
});

router.get('/api/slots', guard('appointments'), (req, res) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ slots: [] });
  res.json({ slots: D.availableSlots(req.staff.clinic, date, req.query.dentist || null, '1970-01-01T00:00:00Z').map((s) => ({ time: s.label })) });
});
