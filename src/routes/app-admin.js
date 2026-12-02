/** Reports, recalls, the message log, the education library and the branch comparison. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, percent, stat, planAllows, dailySubNav, reportsSubNav, settingsSubNav } from '../views/layout.js';
import { splineChartCard, kpiStrip } from '../views/bento.js';
import { showDateTime, showDateYear, showLocalDate, addDays, nowIso } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { id, slugify } from '../lib/ids.js';
import { usageThisMonth } from '../lib/whatsapp/index.js';
import { lintAll } from '../lib/compliance.js';
import { ARTICLE_TEMPLATES } from '../lib/articles.js';
import { toCsv } from '../lib/csv.js';
import { canApprove, isClinician } from '../lib/roles.js';
import { PLANS, FAIR_USE } from '../lib/pricing.js';
import { finance } from '../services/billing.js';
import { chatsThisMonth } from '../services/receptionist.js';
import { Router, num } from './util.js';

export const router = Router();

/* ---------- Reports ---------- */
router.get('/reports', guard('reports'), (req, res) => {
  const { clinic, role, user, memberships } = req.staff; const t = req.t;
  const period = ['30', '90', 'all'].includes(req.query.period) ? req.query.period : '30';
  const since = period === 'all' ? '2000-01-01T00:00:00Z' : addDays(nowIso(), -Number(period));
  const r = D.report(clinic.id, since);
  const retention = planAllows(clinic, 'retention');
  const max = Math.max(1, ...r.monthly.map((m) => m.amount));
  const clinical = role === 'dentist';
  const tab = (k, l) => html`<a href="/app/reports?period=${k}" ${period === k ? raw('aria-current="page"') : ''}>${l}</a>`;
  const rateChip = (a, b) => (b ? chip(`${Math.round((a / b) * 100)}%`, D.noShowBand(a / b)) : '–');
  const branches = role === 'dentist' ? [] : db.all('SELECT c.id, c.name FROM clinics c JOIN memberships m ON m.clinic_id = c.id WHERE m.user_id = ? AND m.role = ? AND m.active = 1 ORDER BY c.name', user.id, role)
    .map((c) => ({ ...c, r: D.report(c.id, since) }));
  const labs = db.get("SELECT COUNT(*) AS total, SUM(status = 'completed') AS done FROM lab_orders WHERE clinic_id = ? AND created_at >= ?", clinic.id, since);
  const quality = html`<section><header class="label" style="margin-bottom:10px">Treatment quality</header>${kpiStrip([
    { label: 'Treatment completion', value: percent(r.completed, r.started), delta: `${r.completed} of ${r.started} started`, barLabel: 'Completion', barPct: r.started ? Math.round((r.completed / r.started) * 100) : 100, barColor: 'mint' },
    ...(retention ? [{ label: 'Post-op flag rate', value: percent(r.postopsFlagged, r.postopsSent), delta: `${r.postopsFlagged} of ${r.postopsSent} check-ins`, deltaKind: r.postopsFlagged ? 'bad' : 'good', barLabel: 'Flagged', barPct: r.postopsSent ? Math.round((r.postopsFlagged / r.postopsSent) * 100) : 0, barColor: 'coral' }] : []),
    { label: 'Treatments stopped', value: r.abandoned, delta: 'Abandoned in period', barLabel: 'Drop-off', barPct: r.started ? Math.round((r.abandoned / r.started) * 100) : 0, barColor: 'lime' }
  ])}</section>`;
  const money = retention ? html`<section class="section"><header><h2>Recovered revenue</h2></header>${kpiStrip([
      { label: 'Recovered revenue', value: rupees(r.revenue), delta: 'Estimated', deltaKind: 'good', barLabel: 'Value recovered', barPct: r.revenue ? 75 : 10, barColor: 'mint' },
      { label: 'Sittings recovered', value: r.sittingsRecovered, delta: 'Completed later', barLabel: 'Recovery', barPct: r.sittingsRecovered ? 65 : 10, barColor: 'lime' },
      { label: 'Recalls converted', value: r.recallsConverted, delta: `${r.recallsSent} nudges sent`, barLabel: 'Conversion', barPct: r.recallsSent ? Math.round((r.recallsConverted / r.recallsSent) * 100) : 0, barColor: 'sky' },
      { label: 'Reminders sent', value: r.remindersSent, delta: 'Visits & sittings', barLabel: 'Outreach', barPct: r.remindersSent ? 85 : 10, barColor: 'mint' }
    ])}
    <div class="two-col" style="margin-top:20px"><div><header class="label" style="margin-bottom:10px">By month</header>
      ${r.monthly.length ? html`<div class="bars">${r.monthly.map((m) => { const w = Math.max(3, m.amount / max * 100); return html`<div class="bar-row"><span class="mono">${m.month}</span><div class="bar"><i style="width:${w}%"></i><span class="${w < 35 ? 'out' : ''}" ${w < 35 ? raw(`style="left:calc(${w}% + 8px)"`) : ''}>${rupees(m.amount)}</span></div></div>`; })}</div>` : empty('Nothing recovered yet', 'The first recovered sitting or recall appears here.')}</div>
      <div><header class="label" style="margin-bottom:10px">How these numbers are counted</header><dl class="kv"><dt>Sitting recovered</dt><dd>It got no reply, was missed or was moved, and was later completed. Counted at that treatment's fee per sitting.</dd><dt>Recall converted</dt><dd>A patient we nudged or listed as lapsed who then came in. Counted at your recall visit fee (${rupees(clinic.fee_recall)}).</dd><dt>Not counted</dt><dd>Patients who simply confirmed. They would likely have come anyway.</dd></dl></div></div></section>`
    : html`<div class="callout info" style="margin-top:24px">The recovered revenue report is part of the Retain plan.</div>`;
  const noShows = html`<section class="section"><header><h2>No-show breakdown</h2><span>${rateChip(r.noShow, r.done + r.noShow)} <span class="small muted">${r.noShow} of ${r.done + r.noShow} visits</span></span></header>
    <div class="two-col">${branches.length > 1 ? html`<div><header class="label" style="margin-bottom:8px">By branch</header><ul class="list">${branches.map((b) => html`<li><span>${b.name}<br><span class="small muted">${b.r.noShow} of ${b.r.done + b.r.noShow}</span></span>${rateChip(b.r.noShow, b.r.done + b.r.noShow)}</li>`)}</ul></div>` : ''}
      <div><header class="label" style="margin-bottom:8px">By dentist</header>${r.byDentist.length ? html`<ul class="list">${r.byDentist.map((d) => html`<li><span>${d.name}<br><span class="small muted">${d.noShow} of ${d.visits}</span></span>${rateChip(d.noShow, d.visits)}</li>`)}</ul>` : empty('No visits yet', '')}</div>
      <div><header class="label" style="margin-bottom:8px">Repeat no-show patients (2 or more, all time)</header>${r.repeat.length ? html`<ul class="list">${r.repeat.map((p) => html`<li><span><a href="/app/patients/${p.id}?tab=timeline">${p.name}</a><br><span class="small muted mono">${p.phone}</span></span>${chip(`${p.count} no-shows`, 'alert')}</li>`)}</ul><p class="hint">Consider a confirmation call before their next visit.</p>` : empty('None', 'Nobody has missed twice.')}</div></div></section>`;
  const activity = html`<section class="section"><header><h2>Activity</h2></header>${kpiStrip([
    { label: 'Appointments', value: r.appts, delta: `${r.done} completed`, deltaKind: 'good', barLabel: 'Completed', barPct: r.appts ? Math.round((r.done / r.appts) * 100) : 0, barColor: 'mint' },
    { label: 'Lab orders', value: labs.total, delta: `${labs.done || 0} completed`, barLabel: 'Published', barPct: labs.total ? Math.round(((labs.done || 0) / labs.total) * 100) : 0, barColor: 'sky' }
  ])}</section>`;
  res.send(staffPage(req, {
    title: t('Reports'),
    body: html`${pageHead(t('Reports'), clinical ? 'Clinical quality first, then the clinic numbers.' : 'Counted from real reminders and visits.', retention && !clinical ? html`<a class="btn" href="/app/reports.csv?period=${period}">Export CSV</a>` : '')}${reportsSubNav(req)}
      <nav class="tabs" aria-label="Period">${tab('30', 'Last 30 days')}${tab('90', 'Last 90 days')}${tab('all', 'All time')}</nav>
      <div style="margin-bottom:22px">${splineChartCard(clinic.id, { title: 'Visit & Completion Trend', sub: 'Last 7 days · completed vs booked' })}</div>
      ${clinical ? [quality, noShows, money, activity] : [money, noShows, html`<div class="section">${quality}</div>`, activity]}`
  }));
});
router.get('/reports.csv', guard('reports', 'retention'), (req, res) => {
  const rows = db.all(`SELECT r.created_at, r.kind, r.amount, p.name FROM recoveries r JOIN patients p ON p.id = r.patient_id WHERE r.clinic_id = ? ORDER BY r.created_at DESC`, req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'reports.export' });
  res.type('text/csv').set('Content-Disposition', 'attachment; filename="recovered-revenue.csv"')
    .send(toCsv([['date', 'type', 'patient', 'estimated_amount_inr'], ...rows.map((x) => [x.created_at.slice(0, 10), x.kind, x.name, x.amount])]));
});

/* ---------- Recalls ---------- */
router.get('/recalls', guard('calls', 'retention'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const manage = req.staff.can('settings');
  const rules = db.all('SELECT * FROM recall_rules WHERE clinic_id = ? ORDER BY interval_months', clinic.id);
  const upcoming = db.all(`SELECT r.*, ru.label, p.name AS pname FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id JOIN patients p ON p.id = r.patient_id
    WHERE r.clinic_id = ? AND r.status IN ('pending','nudged') AND p.deleted_at IS NULL ORDER BY r.due_on LIMIT 40`, clinic.id);
  const lapsed = db.get("SELECT COUNT(*) AS n FROM recalls WHERE clinic_id = ? AND status = 'lapsed'", clinic.id).n;
  res.send(staffPage(req, {
    title: t('Recalls'),
    body: html`${pageHead(t('Recalls'), 'Routine visits come back on a schedule. Patients who do not respond move to Call today as lapsed.')}${dailySubNav(req)}
      ${manage ? '' : html`<div class="callout info" style="margin-bottom:16px">Recall rules are managed by the clinic owner. Contact them to add or change recall schedules.</div>`}
      <section><header class="label" style="margin-bottom:8px">Recall rules</header>
        <div class="tablewrap"><table class="cards"><thead><tr><th>Recall</th><th>Every</th><th>Status</th>${manage ? html`<th></th>` : ''}</tr></thead><tbody>${rules.map((r) => html`<tr>
          <td data-th="Recall">${manage ? html`<form method="post" action="/app/recalls/${r.id}" class="row" id="rule-${r.id}"><input name="label" aria-label="Recall name" value="${r.label}" required maxlength="60"></form>` : r.label}</td>
          <td class="num" data-th="Every">${r.interval_months} months</td><td data-th="Status">${r.active ? chip('Active', 'ok') : chip('Paused')}</td>
          ${manage ? html`<td class="actions"><button class="btn sm" type="submit" form="rule-${r.id}">Rename</button> <form method="post" action="/app/recalls/${r.id}/toggle" class="inline-form"><button class="btn sm quiet" type="submit">${r.active ? 'Pause' : 'Resume'}</button></form></td>` : ''}</tr>`)}</tbody></table></div>
        ${manage ? html`<form method="post" action="/app/recalls" class="panel stack" style="margin-top:12px"><h3>Add a recall</h3><div class="form-grid"><div class="field"><label for="rl">Name</label><input id="rl" name="label" placeholder="Orthodontic review" required></div><div class="field"><label for="rm">Every (months)</label><input id="rm" name="months" type="number" min="1" max="60" value="6" required><div class="hint">Shorter intervals send more messages.</div></div></div><div><button class="btn primary" type="submit">Add recall</button></div></form>` : ''}
        <p class="hint">New rules apply from each patient's next completed visit.</p></section>
      <section class="section"><header><h2>Coming up</h2>${lapsed ? html`<a href="/app/calls?kind=lapsed_recall">${lapsed} lapsed to call</a>` : ''}</header>
        ${upcoming.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>Patient</th><th>Recall</th><th>Due</th><th>Status</th></tr></thead><tbody>${upcoming.map((r) => html`<tr><td data-th="Patient"><a class="name" href="/app/patients/${r.patient_id}">${r.pname}</a></td><td data-th="Recall">${r.label}</td><td data-th="Due">${showLocalDate(r.due_on)}</td><td data-th="Status">${statusChip(r.status)}</td></tr>`)}</tbody></table></div>` : empty('No recalls scheduled', 'Recalls are created when a visit is completed.')}</section>`
  }));
});
router.post('/recalls', guard('settings', 'retention'), (req, res) => {
  const label = String(req.body.label || '').trim().slice(0, 60);
  if (!label) throw new D.UserError('Name the recall.');
  db.run('INSERT INTO recall_rules (id, clinic_id, code, label, interval_months) VALUES (?,?,?,?,?)', id('rr_'), req.staff.clinic.id, slugify(label), label, num(req.body.months, 1, 60, 'Months'));
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'recall_rule.create' });
  res.flash('Recall added.'); res.redirect('/app/recalls');
});
router.post('/recalls/:id', guard('settings', 'retention'), (req, res) => {
  const label = String(req.body.label || '').trim().slice(0, 60);
  if (!label) throw new D.UserError('Name the recall.');
  db.run('UPDATE recall_rules SET label = ? WHERE id = ? AND clinic_id = ?', label, req.params.id, req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'recall_rule.rename', entity: 'recall_rule', entityId: req.params.id });
  res.flash('Renamed.'); res.redirect('/app/recalls');
});
router.post('/recalls/:id/toggle', guard('settings', 'retention'), (req, res) => {
  db.run('UPDATE recall_rules SET active = 1 - active WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'recall_rule.toggle', entity: 'recall_rule', entityId: req.params.id });
  res.redirect('/app/recalls');
});

/* ---------- Messages ---------- */
router.get('/messages', guard('messages'), (req, res) => {
  const { clinic } = req.staff;
  const used = usageThisMonth(clinic.id);
  const pct = Math.min(100, Math.round(used / clinic.message_quota * 100));
  const chats = chatsThisMonth(clinic.id);
  const rows = db.all(`SELECT m.*, p.name AS pname FROM messages m LEFT JOIN patients p ON p.id = m.patient_id WHERE m.clinic_id = ? ORDER BY m.created_at DESC LIMIT 60`, clinic.id);
  const patients = db.all('SELECT id, name, phone FROM patients WHERE clinic_id = ? AND deleted_at IS NULL ORDER BY name LIMIT 500', clinic.id);
  res.send(staffPage(req, {
    title: req.t('Messages'),
    body: html`${pageHead(req.t('Messages'), 'This log shows every WhatsApp message sent or received by this clinic. All outgoing messages are about the patient\'s own care: appointments, reminders and follow-ups. No promotional messages are sent.')}${settingsSubNav(req)}
      <div class="panel" style="margin-bottom:22px"><div class="row between"><strong>Message quota this month</strong><span class="mono num">${used} of ${clinic.message_quota}</span></div><div class="meter ${pct >= 70 ? 'warn' : ''}" style="margin-top:8px" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>${used > clinic.message_quota ? html`<p class="small" style="margin-top:8px">Over the included messages. Extra reminder-type messages are ₹0.25 each before GST.</p>` : pct >= 70 ? html`<p class="small" style="margin-top:8px"><strong>${pct}% of this month's messages used.</strong></p>` : ''}
        ${planAllows(clinic, 'receptionist') ? html`<p class="small muted" style="margin-top:8px">Receptionist replies this month: <span class="mono">${chats} of ${FAIR_USE.receptionistChats}</span></p>` : ''}
        <p class="small muted" style="margin-top:8px">Provider: <span class="mono">${config.whatsapp.provider}</span>${config.whatsapp.provider === 'console' ? ' (messages are logged, not delivered)' : ''}</p></div>
      ${config.isProd || !patients.length ? '' : html`<section class="panel" style="margin-bottom:22px"><h2>Simulate a patient reply</h2><p class="muted small"><strong>[Development mode, not visible in production]</strong> Pretend a patient sent a WhatsApp message. Reply 1 or 2 to a reminder, or ask a question to try the receptionist.</p>
        <form method="post" action="/app/messages/simulate" class="row" style="margin-top:12px;align-items:flex-end"><div class="grow"><label for="sp">Patient</label><select id="sp" name="phone" required>${patients.map((p) => html`<option value="${p.phone}">${p.name} · ${p.phone}</option>`)}</select></div><div style="width:120px"><label for="st">Reply</label><input id="st" name="text" value="1" required></div><button class="btn primary" type="submit">Send reply</button></form></section>`}
      ${rows.length ? html`<div class="tablewrap"><table><thead><tr><th>When</th><th>Patient</th><th></th><th>Message</th><th>Status</th></tr></thead><tbody>${rows.map((m) => html`<tr><td class="nowrap small">${showDateTime(m.created_at)}</td><td>${m.pname || ''}</td><td>${m.direction === 'out' ? chip('Sent', 'accent') : chip('Reply')}</td><td style="max-width:420px;white-space:pre-wrap">${m.body}</td><td>${m.status === 'sent' || m.status === 'received' ? chip(m.status, 'ok') : chip(m.status, m.status === 'skipped' ? 'warn' : 'alert')}${m.error ? html`<div class="small muted">${m.error}</div>` : ''}</td></tr>`)}</tbody></table></div>` : empty('No messages yet', 'Messages appear here once reminders start to go out.')}`
  }));
});
router.post('/messages/simulate', guard('messages'), async (req, res) => {
  if (config.isProd) throw new D.UserError('Not available in production.', 403);
  const p = db.get('SELECT * FROM patients WHERE clinic_id = ? AND phone = ? AND deleted_at IS NULL', req.staff.clinic.id, req.body.phone);
  if (!p) throw new D.UserError('Patient not found.', 404);
  const out = await D.handleInbound(p.phone, req.body.text);
  res.flash(out.handled ? `Reply handled: ${out.action.replace(/_/g, ' ')}.` : `Reply not matched (${out.reason}).`, out.handled ? 'ok' : 'error');
  res.redirect('/app/messages');
});

/* ---------- Education content ---------- */
const approvalNote = (req) => {
  const { membership } = req.staff;
  if (canApprove(membership)) return '';
  const msg = isClinician(membership) ? 'Ask the clinic owner or admin to add your qualification in Team. You need it to approve articles.' : 'Only a dentist with a recorded qualification can approve articles. You can add drafts and edit them.';
  return html`<div class="callout" style="margin-bottom:16px">${msg}</div>`;
};
router.get('/content', guard('content', 'education'), (req, res) => {
  const { clinic } = req.staff;
  const mine = db.all('SELECT * FROM articles WHERE clinic_id = ? ORDER BY created_at DESC', clinic.id);
  const have = new Set(mine.map((a) => a.template_key));
  res.send(staffPage(req, {
    title: req.t('Education'),
    body: html`${pageHead(req.t('Education'), 'These articles appear on your clinic\'s public pages. Each one must be clinically accurate: your approval makes it live. They never carry booking buttons or offers.')}${settingsSubNav(req)}
      ${approvalNote(req)}
      <section><header class="label" style="margin-bottom:8px">Your articles</header>
        ${mine.length ? html`<div class="tablewrap"><table><thead><tr><th>Title</th><th>Status</th><th></th></tr></thead><tbody>${mine.map((a) => html`<tr><td><a class="name" href="/app/content/${a.id}">${a.title}</a></td><td>${a.status === 'approved' ? html`${chip('Live', 'ok')} <span class="small muted">approved ${showDateYear(a.approved_at)}</span>` : chip('Draft', 'warn')}</td><td class="actions"><a class="btn sm" href="/app/content/${a.id}">${a.status === 'draft' ? 'Review' : 'Open'}</a></td></tr>`)}</tbody></table></div>` : empty('No articles yet', 'Add one from the templates below.')}</section>
      <section class="section"><header><h2>Templates</h2></header><ul class="list">${ARTICLE_TEMPLATES.map((t) => html`<li><span><strong>${t.title}</strong></span>${have.has(t.key) ? chip('Added') : html`<form method="post" action="/app/content" class="inline-form"><input type="hidden" name="key" value="${t.key}"><button class="btn sm" type="submit">${icon('plus')} Add as draft</button></form>`}</li>`)}</ul></section>`
  }));
});
router.post('/content', guard('content', 'education'), (req, res) => {
  const t = ARTICLE_TEMPLATES.find((x) => x.key === req.body.key);
  if (!t) throw new D.UserError('Template not found.', 404);
  const aid = id('ar_');
  db.run('INSERT OR IGNORE INTO articles (id, clinic_id, template_key, slug, title, body, created_at) VALUES (?,?,?,?,?,?,?)', aid, req.staff.clinic.id, t.key, t.key, t.title, t.body, nowIso());
  res.flash('Added as a draft. A dentist must review and approve it before it goes live.');
  res.redirect(`/app/content/${db.get('SELECT id FROM articles WHERE clinic_id = ? AND slug = ?', req.staff.clinic.id, t.key).id}`);
});
const getArticle = (req) => { const a = db.get('SELECT * FROM articles WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id); if (!a) throw new D.UserError('Article not found.', 404); return a; };
router.get('/content/:id', guard('content', 'education'), (req, res) => {
  const a = getArticle(req);
  const { membership } = req.staff;
  const issues = lintAll({ title: a.title, body: a.body });
  const allowed = canApprove(membership);
  res.send(staffPage(req, {
    title: a.title,
    body: html`${pageHead(a.title, a.status === 'approved' ? `Live. Approved ${showDateYear(a.approved_at)}.` : 'Draft. Not visible to the public.', html`<a class="btn quiet" href="/app/content">All articles</a>`)}
      <form method="post" action="/app/content/${a.id}" class="stack">
        <div class="field"><label for="t">Title</label><input id="t" name="title" value="${a.title}" required maxlength="140"></div>
        <div class="field"><label for="b">Article</label><textarea id="b" name="body" rows="18" required>${a.body}</textarea><div class="hint">Use "## Heading" for section headings. Keep it informational.</div></div>
        ${issues.length ? html`<div class="callout"><strong>These phrases break the advertising guidance:</strong><ul style="margin:6px 0 0;padding-left:18px">${issues.map((i) => html`<li>"${i.match}" in the ${i.field}: ${i.label}</li>`)}</ul></div>` : html`<div class="callout info">No advertising issues found. A dentist still needs to confirm it is clinically accurate.</div>`}
        <div class="row"><button class="btn" type="submit">Save changes</button></div></form>
      <section class="section"><header><h2>Dentist approval</h2></header>
        ${a.status === 'approved' ? html`<p class="muted">Live at <a href="/c/${req.staff.clinic.slug}/learn/${a.slug}">/c/${req.staff.clinic.slug}/learn/${a.slug}</a>.</p><form method="post" action="/app/content/${a.id}/unpublish" style="margin-top:10px"><button class="btn quiet" type="submit">Take offline</button></form>`
          : allowed ? html`<form method="post" action="/app/content/${a.id}/approve" class="stack"><label class="check"><input type="checkbox" name="ok" required> <span>I have read this article and it is clinically accurate and suitable for patients.</span></label><div><button class="btn primary" type="submit" ${issues.length ? raw('disabled') : ''}>Approve and publish</button></div></form>`
            : approvalNote(req)}</section>`
  }));
});
router.post('/content/:id', guard('content', 'education'), (req, res) => {
  const a = getArticle(req);
  // Editing live content takes it offline until approved again.
  db.run("UPDATE articles SET title = ?, body = ?, status = 'draft', approved_by = NULL, approved_at = NULL WHERE id = ?", String(req.body.title).trim().slice(0, 140), String(req.body.body).slice(0, 20000), a.id);
  res.flash(a.status === 'approved' ? 'Saved. The article is offline until a dentist approves it again.' : 'Saved.');
  res.redirect(`/app/content/${a.id}`);
});
router.post('/content/:id/approve', guard('content', 'education'), (req, res) => {
  const a = getArticle(req);
  const { membership, user } = req.staff;
  if (!canApprove(membership)) throw new D.UserError('Only a dentist with a recorded qualification can approve.', 403);
  const issues = lintAll({ title: a.title, body: a.body });
  if (issues.length) throw new D.UserError(`Fix the advertising issues first: "${issues[0].match}".`);
  db.run("UPDATE articles SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?", user.id, nowIso(), a.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'article.approve', entity: 'article', entityId: a.id });
  res.flash('Approved and live.');
  res.redirect(`/app/content/${a.id}`);
});
router.post('/content/:id/unpublish', guard('content', 'education'), (req, res) => {
  const a = getArticle(req);
  db.run("UPDATE articles SET status = 'draft', approved_by = NULL, approved_at = NULL WHERE id = ?", a.id);
  res.flash('Article taken offline.');
  res.redirect(`/app/content/${a.id}`);
});

/* ---------- Multi-location ---------- */
router.get('/locations', guard('locations'), (req, res) => {
  const { user, role, clinic } = req.staff; const t = req.t;
  const mine = db.all(`SELECT c.* FROM clinics c JOIN memberships m ON m.clinic_id = c.id WHERE m.user_id = ? AND m.role = ? AND m.active = 1 ORDER BY c.created_at, c.rowid`, user.id, role);
  const since = addDays(nowIso(), -30);
  const rows = mine.map((c) => ({ c, r: D.report(c.id, since), money: finance(c.id),
    patients: db.get('SELECT COUNT(*) AS n FROM patients WHERE clinic_id = ? AND deleted_at IS NULL', c.id).n,
    open: db.get('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL', c.id).n }));
  const sum = (f) => rows.reduce((s, x) => s + f(x), 0);
  const rate = (r) => (r.done + r.noShow ? chip(`${Math.round(r.noShowRate * 100)}%`, D.noShowBand(r.noShowRate)) : '–');
  res.send(staffPage(req, {
    title: t('All locations'),
    body: html`${pageHead(t('All locations'), 'Compare your clinics. Money is this month; everything else is the last 30 days.', req.staff.can('setup') ? html`<a class="btn" href="/app/setup/plan">Add or remove branches</a>` : '')}${reportsSubNav(req)}
      <div class="stats">${stat('Locations', rows.length)}${stat('Received this month', rupees(sum((x) => x.money.income)), '', 'good')}${stat('Spent this month', rupees(sum((x) => x.money.expenses)))}${stat('Profit this month', rupees(sum((x) => x.money.profit)))}${stat('Recovered, 30 days', rupees(sum((x) => x.r.revenue)), 'Retain branches')}</div>
      <div class="tablewrap" style="margin-top:22px"><table class="cards"><thead><tr><th>Clinic</th><th class="right">Patients</th><th class="right">Appointments</th><th class="right">No-show rate</th><th class="right">Treatment completion</th><th class="right">Received</th><th class="right">Spent</th><th class="right">Profit</th><th class="right">Recovered</th><th class="right">Open calls</th></tr></thead><tbody>
        ${rows.map(({ c, r, money, patients, open }) => html`<tr><td data-th="Clinic"><strong>${c.name}</strong>${c.id === clinic.id ? ' ' : ''}<div class="small muted">${c.city || ''} · ${PLANS[c.plan].name}</div></td><td class="right num" data-th="Patients">${patients}</td><td class="right num" data-th="Appointments">${r.appts}</td><td class="right" data-th="No-show rate">${rate(r)}</td><td class="right num" data-th="Completion">${percent(r.completed, r.started)}</td><td class="right num" data-th="Received">${rupees(money.income)}</td><td class="right num" data-th="Spent">${rupees(money.expenses)}</td><td class="right num" data-th="Profit">${rupees(money.profit)}</td><td class="right num" data-th="Recovered">${c.plan === 'retain' ? rupees(r.revenue) : '–'}</td><td class="right num" data-th="Open calls">${c.plan === 'retain' ? open : '–'}</td></tr>`)}</tbody></table></div>
      <p class="hint">No-show rate: green under 10%, amber 10 to 20%, red above 20%.</p>`
  }));
});
