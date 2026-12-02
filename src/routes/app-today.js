/** "Today" differs by role: each person sees what they act on. The lab goes to its queue. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, stat, TASK_LABEL, TASK_KIND, planAllows } from '../views/layout.js';
import { hiddenAdvance, noShowForm } from '../views/components.js';
import { kpiStrip, calendarCard, splineChartCard, stackedInsightsCard } from '../views/bento.js';
import { localDate, showTime, showDateTime, addDays, nowIso } from '../lib/dates.js';
import { finance } from '../services/billing.js';
import { setupChecklist } from '../services/setup.js';
import { Router, dayRange } from './util.js';

export const router = Router();

export const todaysAppointments = (clinicId) => {
  const [from, to] = dayRange(localDate());
  return db.all(
    `SELECT a.*, p.name AS pname, p.phone, s.status AS sitting_status, s.seq, t.name AS tname, t.total_sittings, u.name AS dname,
       (SELECT COUNT(*) FROM patient_events e WHERE e.patient_id = a.patient_id AND e.kind = 'no_show') AS no_shows
     FROM appointments a JOIN patients p ON p.id = a.patient_id LEFT JOIN sittings s ON s.id = a.sitting_id LEFT JOIN treatments t ON t.id = s.treatment_id
     LEFT JOIN users u ON u.id = a.dentist_id
     WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? AND a.status != 'cancelled' ORDER BY a.starts_at`, clinicId, from, to);
};
export const noShowBadge = (n) => (n ? chip(`${n} no-show${n > 1 ? 's' : ''}`, n > 1 ? 'alert' : 'warn') : '');

function schedule(req, appts, { chairside = false } = {}) {
  const t = req.t;
  return html`<section class="section"><header><h2>${chairside ? 'Chairside' : t('Schedule')}</h2><a href="/app/queue">Open queue</a></header>
    ${appts.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Time</th><th>Patient</th><th>${chairside ? 'Clinical context' : 'Reason'}</th><th>Status</th><th></th></tr></thead><tbody>
      ${appts.map((a) => html`<tr><td class="mono num" data-th="Time">${showTime(a.starts_at)}</td>
        <td data-th="Patient"><a class="name" href="/app/patients/${a.patient_id}">${a.pname}</a> ${noShowBadge(a.no_shows)}</td>
        <td data-th="Reason">${chairside && a.tname ? html`<strong>${a.tname}</strong> · sitting ${a.seq} of ${a.total_sittings}` : a.reason || 'Visit'} ${!chairside && a.sitting_status && a.sitting_status !== 'done' ? statusChip(a.sitting_status, t) : ''}</td>
        <td data-th="Status">${statusChip(a.status, t)}</td>
        <td class="actions">${a.status === 'booked' ? html`${hiddenAdvance(a.id, 'arrived', t('Arrived'))} ${noShowForm(a.id, D.NO_SHOW_REASONS)}`
          : a.status === 'arrived' ? hiddenAdvance(a.id, 'in_consult', t('Start consult')) : a.status === 'in_consult' ? hiddenAdvance(a.id, 'done', t('Finish'), 'primary') : ''}
          ${chairside ? html`<a class="btn sm quiet" href="/app/patients/${a.patient_id}?tab=records">Record</a> <a class="btn sm quiet" href="/app/patients/${a.patient_id}?tab=teeth">3D Teeth</a>` : ''}</td></tr>`)}
    </tbody></table></div>` : empty('No appointments today', html`Book one from the <a href="/app/appointments?book=1">appointments page</a>.`)}
  </section>`;
}

const callCards = (tasks) => html`<div class="list">${tasks.map((t) => html`<div class="call-card ${t.kind === 'postop_flag' ? 'urgent' : ''}"><div><div class="who"><a class="name" href="/app/patients/${t.patient_id}">${t.patient_name}</a> ${chip(TASK_LABEL[t.kind], TASK_KIND[t.kind])}</div><div class="why">${t.note}</div></div><a class="btn sm" href="tel:${t.patient_phone}">${icon('phone')} ${t.patient_phone}</a></div>`)}</div>`;

/** Patient requests that need a person: deletion approvals everywhere; reschedules on Core (no Call today). */
function requests(req, tasks) {
  const { staff } = req;
  const erasure = tasks.filter((t) => t.kind === 'erasure_request');
  const moves = planAllows(staff.clinic, 'retention') ? [] : tasks.filter((t) => t.kind === 'reschedule');
  const showErasure = erasure.length && (staff.role === 'owner' || staff.role === 'admin');
  if (!showErasure && !moves.length) return '';
  return html`<section class="section"><header><h2>Patient requests</h2></header><div class="list">
    ${showErasure ? erasure.map((t) => html`<div class="call-card"><div><div class="who"><a class="name" href="/app/patients/${t.patient_id}">${t.patient_name}</a> ${chip('Data deletion request', 'warn')}</div>
      <div class="why">${t.approved_at ? 'Approved by the owner. The admin can now erase the patient from the record page.' : 'Asked for their data to be deleted. The owner approves, then the admin erases.'}</div></div>
      ${!t.approved_at && staff.role === 'owner' ? html`<form method="post" action="/app/erasure/${t.id}/approve" data-confirm="Approve deleting this patient's data?"><button class="btn sm" type="submit">Approve deletion</button></form>` : ''}</div>`) : ''}
    ${moves.map((t) => html`<div class="call-card"><div><div class="who"><a class="name" href="/app/patients/${t.patient_id}">${t.patient_name}</a> ${chip(TASK_LABEL[t.kind], TASK_KIND[t.kind])}</div><div class="why">${t.note}</div></div>
      <div class="row"><a class="btn sm" href="tel:${t.patient_phone}">${icon('phone')} Call</a><form method="post" action="/app/calls/${t.id}/resolve"><input type="hidden" name="outcome" value="reached"><button class="btn sm quiet" type="submit">Done</button></form></div></div>`)}
  </div></section>`;
}

const needingDates = (clinicId) => db.all(
  `SELECT t.id, t.name, t.patient_id, p.name AS pname FROM treatments t JOIN patients p ON p.id = t.patient_id
   WHERE t.clinic_id = ? AND t.status = 'active' AND p.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM sittings s WHERE s.treatment_id = t.id AND s.status IN ('scheduled','confirmed','no_reply','reschedule_requested')) ORDER BY t.created_at`, clinicId);

function ownerView(req, ctx, setupBox = '') {
  const { clinic } = req.staff; const t = req.t;
  const { appts, tasks, health } = ctx;
  const retention = planAllows(clinic, 'retention');
  const rep = D.report(clinic.id, `${localDate().slice(0, 7)}-01T00:00:00Z`);
  const money = finance(clinic.id);
  const noShows = appts.filter((a) => a.status === 'no_show').length;
  const doneCount = appts.filter((a) => a.status === 'done').length;
  const utilPct = appts.length ? Math.round(((doneCount + appts.filter((a) => a.status === 'in_consult').length) / appts.length) * 100) : 0;
  const nsPct = rep.done + rep.noShow ? Math.round((rep.noShow / (rep.done + rep.noShow)) * 100) : 0;
  const compPct = rep.done + rep.noShow ? 100 - nsPct : 100;
  const healthCard = retention
    ? html`<div class="callout ${health.ok ? 'ok' : ''}"><strong>Data health.</strong> ${health.ok ? `Every active treatment (${health.activeTreatments}) has an upcoming sitting.` : html`${health.unscheduled} of ${health.activeTreatments} active treatments have no upcoming sitting, so reminders cannot run for them. <a href="/app/treatments?filter=unscheduled">Review them</a>.`}</div>`
    : html`<div class="callout info">Retain adds sitting follow-ups, recalls, a Call today list and a recovered revenue report. <a href="/app/settings?tab=plan">See the plan</a>.</div>`;
  const kpis = [
    ...(retention ? [{ label: t('Recovered this month'), value: rupees(rep.revenue), delta: `${rep.sittingsRecovered} sittings`, deltaKind: 'good', barLabel: 'Recalls converted', barPct: Math.min(100, rep.recallsConverted * 15 || 20), barColor: 'lime', href: '/app/reports' }] : []),
    { label: 'Appointments today', value: appts.length, delta: `${doneCount} done`, deltaKind: 'good', barLabel: 'Schedule utilization', barPct: utilPct || 12, barColor: 'mint', href: '/app/appointments' },
    { label: t('No-shows today'), value: noShows, delta: `${nsPct}% month rate`, deltaKind: noShows || nsPct > 15 ? 'bad' : '', barLabel: 'No-show rate', barPct: nsPct || 4, barColor: 'coral', href: '/app/reports' },
    { label: 'Received this month', value: rupees(money.income), delta: `${rupees(money.outstanding)} open`, barLabel: 'Collection health', barPct: money.income + money.outstanding ? Math.round((money.income / (money.income + money.outstanding)) * 100) : 100, barColor: 'sky', href: '/app/finance' }
  ];
  return html`${kpiStrip(kpis)}
    <div class="b-grid">
      ${calendarCard(clinic.id)}
      ${splineChartCard(clinic.id)}
    </div>
<<<<<<< HEAD
    <div class="role-split">
      <div class="stack">${schedule(req, appts)}</div>
      <aside class="stack">${healthCard}${setupBox}</aside>
    </div>`;
=======
    <div class="b-grid" style="margin-top:20px">
      <section class="b-card stack"><div class="b-card-head"><div><h3>Operations &amp; Health</h3><p class="small muted">${tasks.length} open tasks · ${tasks.filter((x) => x.kind === 'postop_flag').length} post-op flags</p></div>${retention ? html`<a class="b-pill-link" href="/app/calls">${t('Call today')} ↗</a>` : ''}</div>${healthCard}${setupBox}</section>
      ${stackedInsightsCard({ avgVisits: rep.done + rep.noShow, conversionPct: compPct, activeTreatments: health.activeTreatments, unscheduled: health.unscheduled })}
    </div>
    ${schedule(req, appts)}`;
>>>>>>> c6032f3 (feat(ui): DentRa glassmorphic bento clinic redesign across phases 1-4)
}

function dentistView(req, ctx) {
  const { clinic, user } = req.staff;
  const { appts, tasks } = ctx;
  const flags = tasks.filter((x) => x.kind === 'postop_flag');
  const undated = needingDates(clinic.id);
  const results = db.all(`SELECT o.id, o.order_code, o.test_type, o.completed_at, p.name AS pname FROM lab_orders o JOIN patients p ON p.id = o.patient_id
    WHERE o.clinic_id = ? AND o.dentist_id = ? AND o.status = 'completed' AND o.completed_at > ? ORDER BY o.completed_at DESC LIMIT 6`, clinic.id, user.id, addDays(nowIso(), -3));
  const rejected = db.all(`SELECT o.id, o.order_code, o.reject_reason, p.name AS pname FROM lab_orders o JOIN patients p ON p.id = o.patient_id WHERE o.clinic_id = ? AND o.dentist_id = ? AND o.status = 'rejected'`, clinic.id, user.id);
  const drafts = planAllows(clinic, 'education') ? db.get("SELECT COUNT(*) AS n FROM articles WHERE clinic_id = ? AND status = 'draft'", clinic.id).n : 0;
  const doneCount = appts.filter((a) => a.status === 'done').length;
  const kpis = [
    { label: 'Patients today', value: appts.length, delta: `${doneCount} done`, deltaKind: 'good', barLabel: 'Chairside progress', barPct: appts.length ? Math.round((doneCount / appts.length) * 100) : 0, barColor: 'mint' },
    { label: 'Post-op flags', value: flags.length, delta: flags.length ? 'Needs attention' : 'All clear', deltaKind: flags.length ? 'bad' : 'good', barLabel: 'Urgent clinical follow-up', barPct: flags.length ? 85 : 8, barColor: 'coral' },
    { label: 'Lab results ready', value: results.length, delta: rejected.length ? `${rejected.length} re-collect` : 'Last 3 days', deltaKind: rejected.length ? 'bad' : 'good', barLabel: 'Completed lab work', barPct: results.length ? 75 : 10, barColor: 'sky', href: '/app/lab' },
    { label: 'Undated treatments', value: undated.length, delta: drafts ? `${drafts} edu drafts` : 'Active plans', deltaKind: undated.length ? 'bad' : 'good', barLabel: 'Next sittings set', barPct: undated.length ? 45 : 100, barColor: 'lime', href: '/app/treatments' }
  ];
  return html`${kpiStrip(kpis)}
    ${flags.length ? html`<section style="margin-bottom:18px"><header class="label" style="margin-bottom:8px">Post-op flags: reported pain or swelling</header>${callCards(flags)}</section>` : ''}
    <div class="role-split">
      <div class="stack">${schedule(req, appts, { chairside: true })}</div>
      <aside class="stack">
        ${drafts ? html`<div class="callout info"><strong>${drafts} education article${drafts > 1 ? 's' : ''} awaiting approval.</strong> <a href="/app/content">Review in Education</a>.</div>` : ''}
        <section class="panel stack"><header class="label">Lab results and re-collections</header>
          ${results.length || rejected.length ? html`<ul class="list">${rejected.map((o) => html`<li><span><a href="/app/lab/${o.id}">${o.order_code}</a> ${o.pname}<br><span class="small muted">${o.reject_reason}</span></span>${chip('Re-collect needed', 'alert')}</li>`)}${results.map((o) => html`<li><span><a href="/app/lab/${o.id}">${o.order_code}</a> ${o.pname}<br><span class="small muted">${o.test_type} · ${showDateTime(o.completed_at)}</span></span>${chip('Ready', 'ok')}</li>`)}</ul>` : empty('Nothing new', 'Completed lab work from the last 3 days appears here.')}</section>
        <section class="panel stack"><header class="label">Treatments needing a date</header>
          ${undated.length ? html`<p class="small muted">${undated.length} active treatment${undated.length > 1 ? 's have' : ' has'} no next sitting scheduled.</p><ul class="list">${undated.slice(0, 6).map((x) => html`<li><span><a href="/app/patients/${x.patient_id}?tab=treatments">${x.pname}</a><br><span class="small muted">${x.name}</span></span><a class="btn sm" href="/app/patients/${x.patient_id}?tab=treatments">Set date</a></li>`)}</ul>` : empty('All dated', 'Every active treatment has a next sitting.')}</section>
      </aside>
    </div>`;
}

function deskView(req, ctx) {
  const { clinic } = req.staff; const t = req.t;
  const { appts, tasks } = ctx;
  const retention = planAllows(clinic, 'retention');
  const count = (s) => appts.filter((a) => a.status === s).length;
  const noConsent = db.get('SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL AND opt_in = 0', clinic.id).n;
  const fresh = db.get('SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL AND created_at > ?', clinic.id, addDays(nowIso(), -7)).n;
  const toPrint = db.all(`SELECT o.id, o.order_code, o.test_type, p.name AS pname FROM lab_orders o JOIN patients p ON p.id = o.patient_id WHERE o.clinic_id = ? AND o.status = 'completed' AND o.delivery = 'print'`, clinic.id);
  const toSign = db.all(`SELECT f.id, f.title, f.patient_id, p.name AS pname FROM consent_forms f JOIN patients p ON p.id = f.patient_id WHERE f.clinic_id = ? AND f.status = 'pending' AND p.deleted_at IS NULL ORDER BY f.created_at`, clinic.id);
  const kpis = [
    { label: t('Expected'), value: count('booked'), delta: `${appts.length} booked`, barLabel: 'Checked in', barPct: appts.length ? Math.round(((count('arrived') + count('in_consult') + count('done')) / appts.length) * 100) : 0, barColor: 'mint', href: '/app/queue' },
    { label: t('Waiting now'), value: count('arrived'), delta: `${count('in_consult')} in consult`, deltaKind: count('arrived') ? 'bad' : 'good', barLabel: 'Consults done', barPct: appts.length ? Math.round((count('done') / appts.length) * 100) : 0, barColor: 'lime', href: '/app/queue' },
    ...(retention ? [{ label: t('Call today'), value: tasks.length, delta: `${toPrint.length} lab PDFs`, deltaKind: tasks.length ? 'bad' : 'good', barLabel: 'Calls remaining', barPct: tasks.length ? 70 : 10, barColor: 'coral', href: '/app/calls' }] : []),
    { label: t('No WhatsApp consent'), value: noConsent, delta: `${fresh} new this week`, barLabel: 'Ask at reception', barPct: noConsent ? 40 : 100, barColor: 'sky', href: '/app/patients?filter=noconsent' }
  ];
  return html`${kpiStrip(kpis)}
    <div class="b-grid" style="margin-bottom:20px">
      ${calendarCard(clinic.id)}
      <div class="stack">
        ${toPrint.length || toSign.length ? html`
          <section class="panel stack"><header class="label">Lab reports ready to print or hand over</header>${toPrint.length ? html`<ul class="list">${toPrint.map((o) => html`<li><span>${o.pname}<br><span class="small muted">${o.order_code} · ${o.test_type}</span></span><a class="btn sm" href="/app/lab/${o.id}">Open</a></li>`)}</ul>` : empty('Nothing to print', '')}</section>
          <section class="panel stack"><header class="label">Consent forms awaiting signature</header>${toSign.length ? html`<ul class="list">${toSign.slice(0, 8).map((f) => html`<li><span>${f.pname}<br><span class="small muted">${f.title}</span></span><a class="btn sm" href="/app/consent/${f.id}">Open</a></li>`)}</ul>` : empty('Nothing waiting', '')}</section>` : ''}
        ${retention && tasks.length ? html`<section class="panel stack"><header class="row between"><span class="label">${t('Call today')}</span><a class="small" href="/app/calls">See all ${tasks.length}</a></header>${callCards(tasks.slice(0, 4))}</section>` : ''}
      </div>
    </div>
    ${schedule(req, appts)}`;
}

router.get('/', (req, res, next) => (req.staff.role === 'lab' ? res.redirect('/app/lab') : next()), guard('appointments'), (req, res) => {
  const { clinic, role, membership } = req.staff; const t = req.t;
  const ctx = { appts: todaysAppointments(clinic.id), tasks: D.openTasks(clinic.id), health: D.dataHealth(clinic.id) };
  const calls = planAllows(clinic, 'retention') ? ctx.tasks : [];
  const dual = role === 'owner' && !!membership.is_dentist;
  const chair = dual && req.query.view === 'chair';
  const checklist = setupChecklist(clinic);
  const setupBox = checklist.some((s) => !s.done) && !clinic.setup_done_at ? html`<section class="panel"><h2>Finish setting up</h2><p class="small muted">${checklist.filter((s) => s.done).length} of ${checklist.length} done</p><ul class="checklist">${checklist.filter((s) => !s.done).map((s) => html`<li class="no"><span class="mark">·</span><span>${role !== 'admin' && s.adminOnly ? html`${s.label} <span class="small muted">(your admin does this)</span>` : html`<a href="${s.href}">${s.label}</a>`}</span></li>`)}</ul></section>` : '';
  let view;
  if (role === 'dentist' || chair) view = dentistView(req, { ...ctx, tasks: calls });
  else if (role === 'front_desk') view = deskView(req, { ...ctx, tasks: calls });
  else if (role === 'admin') {
    const left = checklist.filter((s) => !s.done).length;
    const credGaps = db.get("SELECT COUNT(*) AS n FROM memberships WHERE clinic_id = ? AND active = 1 AND (role = 'dentist' OR (role = 'owner' AND is_dentist = 1)) AND (qualification IS NULL OR council_reg IS NULL)", clinic.id).n;
    const erasureReady = ctx.tasks.filter((x) => x.kind === 'erasure_request' && x.approved_at).length;
    const deletions = db.get("SELECT COUNT(*) AS n FROM audit_log WHERE clinic_id = ? AND action = 'record.delete'", clinic.id).n;
    view = html`<div class="stats">
        ${stat('Setup remaining', left, `${checklist.length - left} of ${checklist.length} done`, left ? 'hot' : 'good', '/app/setup')}
        ${stat('Credential gaps', credGaps, 'Dentists missing qualification or reg', credGaps ? 'hot' : '', '/app/team')}
        ${stat('Ready to erase', erasureReady, 'Approved by owner', erasureReady ? 'hot' : '')}
        ${stat('Records deleted', deletions, 'Audit logged', '', '/app/setup/deletions')}
      </div>
      <div class="role-split">
        <div class="stack" style="margin-top:32px">${setupBox || html`<div class="callout ok">Setup is complete.</div>`}<div class="row"><a class="btn" href="/app/setup">Setup checklist</a><a class="btn" href="/app/team">Team and credentials</a><a class="btn" href="/app/setup/deletions">Deletion log</a></div></div>
        <div>${schedule(req, ctx.appts)}</div>
      </div>`;
  }
  else view = ownerView(req, { ...ctx, tasks: calls }, setupBox);
  const switcher = dual ? html`<nav class="tabs" aria-label="Workspace"><a href="/app" ${chair ? '' : raw('aria-current="page"')}>Business view</a><a href="/app?view=chair" ${chair ? raw('aria-current="page"') : ''}>Chairside view</a></nav>` : '';
  res.send(staffPage(req, {
    title: t('Today'),
    body: html`${pageHead(t('Today'), new Intl.DateTimeFormat(req.lang === 'ta' ? 'ta-IN' : 'en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full' }).format(new Date()),
      html`<a class="btn primary" href="/app/appointments?book=1#book">${icon('plus')} ${t('New appointment')}</a><a class="btn" href="/app/patients">${icon('users')} ${t('Find patient')}</a>`)}
      ${switcher}${view}${requests(req, ctx.tasks)}`
  }));
});
