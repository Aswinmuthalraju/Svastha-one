import { Router } from 'express';
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, statusChip, chip, icon, rupees, planAllows } from '../views/layout.js';
import { confirmForm } from '../views/components.js';
import { showDateTime, showDateYear, showLocalDate, addDays, nowIso, localDate, monthKey } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { id, slugify } from '../lib/ids.js';
import { LANGS } from '../lib/templates.js';
import { usageThisMonth } from '../lib/whatsapp/index.js';
import { lint, lintAll, siteReadiness, RULES } from '../lib/compliance.js';
import { ARTICLE_TEMPLATES } from '../lib/articles.js';
import { createUser, createClinic } from '../bootstrap.js';
import { toCsv } from '../lib/csv.js';

export const router = Router();
const back = (req, fallback) => { try { const u = new URL(req.get('referer') || ''); return u.host === req.get('host') ? u.pathname + u.search : fallback; } catch { return fallback; } };
const num = (v, min, max, label) => { const n = Math.floor(Number(v)); if (!Number.isFinite(n) || n < min || n > max) throw new D.UserError(`${label} must be between ${min} and ${max}.`); return n; };

/* ---------- Reports ---------- */
router.get('/reports', guard('reports'), (req, res) => {
  const { clinic } = req.staff;
  const period = ['30', '90', 'all'].includes(req.query.period) ? req.query.period : '30';
  const since = period === 'all' ? '2000-01-01T00:00:00Z' : addDays(nowIso(), -Number(period));
  const r = D.report(clinic.id, since);
  const max = Math.max(1, ...r.monthly.map((m) => m.amount));
  const completion = r.started ? Math.round((r.completed / r.started) * 100) : null;
  const tab = (k, l) => html`<a href="/app/reports?period=${k}" ${period === k ? raw('aria-current="page"') : ''}>${l}</a>`;
  res.send(staffPage(req, {
    title: 'Reports',
    body: html`${pageHead('Reports', 'What Svastha One brought back, counted from real reminders and visits.', html`<a class="btn" href="/app/reports.csv?period=${period}">Export CSV</a>`)}
      <nav class="tabs" aria-label="Period">${tab('30', 'Last 30 days')}${tab('90', 'Last 90 days')}${tab('all', 'All time')}</nav>
      <div class="stats"><div class="stat good"><span class="label">Recovered revenue</span><b>${rupees(r.revenue)}</b><small>Estimated from your fee per sitting</small></div>
        <div class="stat"><span class="label">Sittings recovered</span><b>${r.sittingsRecovered}</b><small>Missed, unanswered or moved, then completed</small></div>
        <div class="stat"><span class="label">Recalls converted</span><b>${r.recallsConverted}</b><small>${r.recallsSent} nudges sent</small></div>
        <div class="stat"><span class="label">No-show rate</span><b>${r.done + r.noShow ? Math.round(r.noShowRate * 100) + '%' : '–'}</b><small>${r.noShow} of ${r.done + r.noShow} visits</small></div>
        <div class="stat"><span class="label">Treatment completion</span><b>${completion === null ? '–' : completion + '%'}</b><small>${r.completed} of ${r.started} started</small></div></div>
      <div class="two-col" style="margin-top:28px"><section><header class="label" style="margin-bottom:10px">Recovered revenue by month</header>
        ${r.monthly.length ? html`<div class="bars">${r.monthly.map((m) => { const w = Math.max(3, m.amount / max * 100); return html`<div class="bar-row"><span class="mono">${m.month}</span><div class="bar"><i style="width:${w}%"></i><span class="${w < 35 ? 'out' : ''}" ${w < 35 ? raw(`style="left:calc(${w}% + 8px)"`) : ''}>${rupees(m.amount)}</span></div></div>`; })}</div>` : empty('Nothing recovered yet', 'The first recovered sitting or recall appears here.')}</section>
        <section><header class="label" style="margin-bottom:10px">How these numbers are counted</header>
          <ul class="plain small" style="list-style:none;padding:0;margin:0"><li style="padding:8px 0;border-bottom:1px solid var(--line)"><strong>Sitting recovered.</strong> A sitting that got no reply, was missed or was moved, and was later completed. Counted at that treatment's fee per sitting.</li><li style="padding:8px 0;border-bottom:1px solid var(--line)"><strong>Recall converted.</strong> A patient we nudged or listed as lapsed who then came in. Counted at your recall visit fee (${rupees(clinic.fee_recall)}).</li><li style="padding:8px 0"><strong>Not counted.</strong> Patients who simply confirmed. They would likely have come anyway.</li></ul></section></div>
      ${r.remindersSent ? html`<p class="small muted" style="margin-top:20px">${r.remindersSent} appointment reminders sent in this period.</p>` : ''}`
  }));
});
router.get('/reports.csv', guard('reports'), (req, res) => {
  const rows = db.all(`SELECT r.created_at, r.kind, r.amount, p.name FROM recoveries r JOIN patients p ON p.id = r.patient_id WHERE r.clinic_id = ? ORDER BY r.created_at DESC`, req.staff.clinic.id);
  res.type('text/csv').set('Content-Disposition', 'attachment; filename="recovered-revenue.csv"')
    .send(toCsv([['date', 'type', 'patient', 'estimated_amount_inr'], ...rows.map((x) => [x.created_at.slice(0, 10), x.kind, x.name, x.amount])]));
});

/* ---------- Recalls ---------- */
router.get('/recalls', guard('calls'), (req, res) => {
  const { clinic, role } = req.staff;
  const rules = db.all('SELECT * FROM recall_rules WHERE clinic_id = ? ORDER BY interval_months', clinic.id);
  const upcoming = db.all(`SELECT r.*, ru.label, p.name AS pname FROM recalls r JOIN recall_rules ru ON ru.id = r.rule_id JOIN patients p ON p.id = r.patient_id
    WHERE r.clinic_id = ? AND r.status IN ('pending','nudged') AND p.deleted_at IS NULL ORDER BY r.due_on LIMIT 40`, clinic.id);
  const lapsed = db.get("SELECT COUNT(*) AS n FROM recalls WHERE clinic_id = ? AND status = 'lapsed'", clinic.id).n;
  res.send(staffPage(req, {
    title: 'Recalls',
    body: html`${pageHead('Recalls', 'Routine visits come back on a schedule. Patients who do not respond move to Call today as lapsed.')}
      <section><header class="label" style="margin-bottom:8px">Recall rules</header>
        <div class="tablewrap"><table><thead><tr><th>Recall</th><th class="right">Every</th><th>Status</th><th></th></tr></thead><tbody>${rules.map((r) => html`<tr><td>${r.label}</td><td class="right num">${r.interval_months} months</td><td>${r.active ? chip('Active', 'ok') : chip('Paused')}</td>
          <td class="actions">${role === 'owner' ? html`<form method="post" action="/app/recalls/${r.id}/toggle" class="inline-form"><button class="btn sm quiet" type="submit">${r.active ? 'Pause' : 'Resume'}</button></form>` : ''}</td></tr>`)}</tbody></table></div>
        ${role === 'owner' ? html`<details class="panel" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">${icon('plus')} Add a recall</summary><form method="post" action="/app/recalls" class="stack" style="margin-top:12px"><div class="form-grid"><div class="field"><label for="rl">Name</label><input id="rl" name="label" placeholder="Orthodontic review" required></div><div class="field"><label for="rm">Every (months)</label><input id="rm" name="months" type="number" min="1" max="60" value="6" required></div></div><div><button class="btn primary" type="submit">Add recall</button></div></form></details>` : ''}
        <p class="hint">New rules apply from each patient's next completed visit.</p></section>
      <section class="section"><header><h2>Coming up</h2>${lapsed ? html`<a href="/app/calls?kind=lapsed_recall">${lapsed} lapsed to call</a>` : ''}</header>
        ${upcoming.length ? html`<div class="tablewrap"><table><thead><tr><th>Patient</th><th>Recall</th><th>Due</th><th>Status</th></tr></thead><tbody>${upcoming.map((r) => html`<tr><td><a class="name" href="/app/patients/${r.patient_id}">${r.pname}</a></td><td>${r.label}</td><td>${showLocalDate(r.due_on)}</td><td>${statusChip(r.status)}</td></tr>`)}</tbody></table></div>` : empty('No recalls scheduled', 'Recalls are created when a visit is completed.')}</section>`
  }));
});
router.post('/recalls', guard('settings'), (req, res) => {
  const label = String(req.body.label || '').trim().slice(0, 60);
  if (!label) throw new D.UserError('Name the recall.');
  db.run('INSERT INTO recall_rules (id, clinic_id, code, label, interval_months) VALUES (?,?,?,?,?)', id('rr_'), req.staff.clinic.id, slugify(label), label, num(req.body.months, 1, 60, 'Months'));
  res.flash('Recall added.'); res.redirect('/app/recalls');
});
router.post('/recalls/:id/toggle', guard('settings'), (req, res) => {
  db.run('UPDATE recall_rules SET active = 1 - active WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id);
  res.redirect('/app/recalls');
});

/* ---------- Messages ---------- */
router.get('/messages', guard('messages'), (req, res) => {
  const { clinic } = req.staff;
  const used = usageThisMonth(clinic.id);
  const pct = Math.min(100, Math.round(used / clinic.message_quota * 100));
  const rows = db.all(`SELECT m.*, p.name AS pname FROM messages m LEFT JOIN patients p ON p.id = m.patient_id WHERE m.clinic_id = ? ORDER BY m.created_at DESC LIMIT 60`, clinic.id);
  const patients = db.all('SELECT id, name, phone FROM patients WHERE clinic_id = ? AND deleted_at IS NULL ORDER BY name LIMIT 500', clinic.id);
  res.send(staffPage(req, {
    title: 'Messages',
    body: html`${pageHead('Messages', 'Every WhatsApp message sent or received. All outgoing messages are utility messages about the patient\'s own care.')}
      <div class="panel" style="margin-bottom:22px"><div class="row between"><strong>Message quota this month</strong><span class="mono num">${used} of ${clinic.message_quota}</span></div><div class="meter ${pct > 85 ? 'warn' : ''}" style="margin-top:8px" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>${used > clinic.message_quota ? html`<p class="small" style="margin-top:8px">Over quota. Extra messages are billed at cost plus a small margin.</p>` : ''}
        <p class="small muted" style="margin-top:8px">Provider: <span class="mono">${config.whatsapp.provider}</span>${config.whatsapp.provider === 'console' ? ' (messages are logged, not delivered)' : ''}</p></div>
      ${config.isProd ? '' : html`<section class="panel" style="margin-bottom:22px"><h2>Simulate a patient reply</h2><p class="muted small">Development only. Pretend a patient answered the last message they received on WhatsApp.</p>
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

/* ---------- Website ---------- */
const getSite = (clinicId) => {
  const s = db.get('SELECT * FROM sites WHERE clinic_id = ?', clinicId) || {};
  let services = []; try { services = JSON.parse(s.services_json || '[]'); } catch { /* empty */ }
  return { ...s, services };
};
const doctorsOf = (clinicId) => db.all(`SELECT u.name, m.council_reg, m.qualification FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.clinic_id = ? AND m.role IN ('owner','dentist') AND m.active = 1 AND m.qualification IS NOT NULL`, clinicId);

router.get('/website', guard('content', 'growth'), (req, res) => {
  const { clinic } = req.staff;
  const site = getSite(clinic.id);
  const rows = [...site.services, ...Array.from({ length: Math.max(0, 8 - site.services.length) }, () => ({}))];
  const ready = siteReadiness({ clinic, doctors: doctorsOf(clinic.id), services: site.services, about: site.about || '' });
  res.send(staffPage(req, {
    title: 'Website',
    body: html`${pageHead('Website', 'A factual public page for your clinic with doctor credentials, services, fee ranges and online booking.',
      html`<a class="btn" href="/c/${clinic.slug}" target="_blank" rel="noopener">${site.published ? 'View live site' : 'Preview'}</a>`)}
      <div class="two-col"><form method="post" action="/app/website" class="stack">
        <div class="field"><label for="about">About the clinic</label><textarea id="about" name="about" rows="5" maxlength="1500" placeholder="Where you are, what you treat, who your dentists are. Facts only.">${site.about || ''}</textarea></div>
        <fieldset style="border:1px solid var(--line);padding:12px;margin:0;border-radius:4px"><legend class="label" style="padding:0 6px">Services and fee ranges (₹)</legend>
          ${rows.map((s, i) => html`<div class="form-grid" style="margin-bottom:10px;grid-template-columns:2fr 1fr 1fr"><div class="field"><label for="sn${i}" class="${s.name || i < 3 ? '' : 'hide'}">Service</label><input id="sn${i}" name="name" value="${s.name || ''}" placeholder="${['Check-up and cleaning', 'Root canal treatment', 'Dental implant'][i] || ''}"></div><div class="field"><label for="sa${i}" class="${i ? 'hide' : ''}">From</label><input id="sa${i}" name="fee_min" type="number" min="0" value="${s.fee_min ?? ''}"></div><div class="field"><label for="sb${i}" class="${i ? 'hide' : ''}">To</label><input id="sb${i}" name="fee_max" type="number" min="0" value="${s.fee_max ?? ''}"></div></div>`)}
        </fieldset>
        <div class="field"><label for="maps">Google Maps link <span class="opt">optional</span></label><input id="maps" name="maps" type="url" value="${site.google_maps_url || ''}" placeholder="https://maps.google.com/..."></div>
        <label class="check"><input type="checkbox" name="published" value="1" ${site.published ? raw('checked') : ''}> <span>Publish the site at <span class="mono">/c/${clinic.slug}</span>. Publishing is only possible when every compliance check passes.</span></label>
        <div><button class="btn primary" type="submit">Save</button></div></form>
      <aside class="stack"><div class="panel"><h3>Compliance checklist</h3><p class="small muted" style="margin:4px 0 8px">A guidance checklist from the advertising advisory and code of ethics. It is not legal advice. ${chip('Lawyer review pending', 'warn')}</p>
        <ul class="checklist">${ready.checks.map((c) => html`<li class="${c.ok ? 'yes' : 'no'}"><span class="mark">${c.ok ? '✓' : '!'}</span><span>${c.label}${c.ok ? '' : html`<br><span class="small muted">${c.hint}</span>`}</span></li>`)}</ul></div>
        <div class="panel"><h3>What we never publish</h3><ul class="small" style="margin:8px 0 0;padding-left:18px">${RULES.map((r) => html`<li>${r.label}</li>`)}</ul></div></aside></div>`
  }));
});
router.post('/website', guard('content', 'growth'), (req, res) => {
  const { clinic } = req.staff;
  const arr = (k) => [].concat(req.body[k] ?? []);
  const services = arr('name').map((n, i) => ({ name: String(n).trim().slice(0, 80), fee_min: arr('fee_min')[i] === '' ? NaN : Number(arr('fee_min')[i]), fee_max: arr('fee_max')[i] === '' ? NaN : Number(arr('fee_max')[i]) }))
    .filter((s) => s.name).map((s) => ({ ...s, fee_min: Number.isFinite(s.fee_min) ? s.fee_min : null, fee_max: Number.isFinite(s.fee_max) ? s.fee_max : null }));
  const about = String(req.body.about || '').slice(0, 1500);
  const maps = String(req.body.maps || '').trim();
  if (maps && !/^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(maps)) throw new D.UserError('Use a Google Maps link that starts with https://');
  const ready = siteReadiness({ clinic, doctors: doctorsOf(clinic.id), services: services.map((s) => ({ ...s, fee_min: s.fee_min ?? NaN, fee_max: s.fee_max ?? NaN })), about });
  const wantPublish = req.body.published === '1';
  const publish = wantPublish && ready.ready;
  db.run('UPDATE sites SET about = ?, services_json = ?, google_maps_url = ?, published = ?, updated_at = ? WHERE clinic_id = ?', about, JSON.stringify(services), maps || null, publish ? 1 : 0, nowIso(), clinic.id);
  audit({ clinicId: clinic.id, ...actor(req), action: publish ? 'site.publish' : 'site.save' });
  if (wantPublish && !publish) res.flash('Saved, but not published. Fix the items marked in the checklist first.', 'error');
  else res.flash(publish ? 'Saved and published.' : 'Saved. The site is not public.');
  res.redirect('/app/website');
});

/* ---------- Education content ---------- */
router.get('/content', guard('content', 'growth'), (req, res) => {
  const { clinic, role } = req.staff;
  const mine = db.all('SELECT * FROM articles WHERE clinic_id = ? ORDER BY created_at DESC', clinic.id);
  const have = new Set(mine.map((a) => a.template_key));
  res.send(staffPage(req, {
    title: 'Education',
    body: html`${pageHead('Education library', 'Informational articles for your public site. Each one is written from a template and goes live only after a dentist approves it. Pages never carry booking buttons or offers.')}
      <section><header class="label" style="margin-bottom:8px">Your articles</header>
        ${mine.length ? html`<div class="tablewrap"><table><thead><tr><th>Title</th><th>Status</th><th></th></tr></thead><tbody>${mine.map((a) => html`<tr><td><a class="name" href="/app/content/${a.id}">${a.title}</a></td><td>${a.status === 'approved' ? html`${chip('Live', 'ok')} <span class="small muted">approved ${showDateYear(a.approved_at)}</span>` : chip('Draft', 'warn')}</td><td class="actions"><a class="btn sm" href="/app/content/${a.id}">${a.status === 'draft' ? 'Review' : 'Open'}</a></td></tr>`)}</tbody></table></div>` : empty('No articles yet', 'Add one from the templates below.')}</section>
      <section class="section"><header><h2>Templates</h2></header><ul class="list">${ARTICLE_TEMPLATES.map((t) => html`<li><span><strong>${t.title}</strong></span>${have.has(t.key) ? chip('Added') : html`<form method="post" action="/app/content" class="inline-form"><input type="hidden" name="key" value="${t.key}"><button class="btn sm" type="submit">${icon('plus')} Add as draft</button></form>`}</li>`)}</ul></section>`
  }));
});
router.post('/content', guard('content', 'growth'), (req, res) => {
  const t = ARTICLE_TEMPLATES.find((x) => x.key === req.body.key);
  if (!t) throw new D.UserError('Template not found.', 404);
  const aid = id('ar_');
  db.run('INSERT OR IGNORE INTO articles (id, clinic_id, template_key, slug, title, body, created_at) VALUES (?,?,?,?,?,?,?)', aid, req.staff.clinic.id, t.key, t.key, t.title, t.body, nowIso());
  res.flash('Added as a draft. A dentist must review and approve it before it goes live.');
  res.redirect(`/app/content/${db.get('SELECT id FROM articles WHERE clinic_id = ? AND slug = ?', req.staff.clinic.id, t.key).id}`);
});
const getArticle = (req) => { const a = db.get('SELECT * FROM articles WHERE id = ? AND clinic_id = ?', req.params.id, req.staff.clinic.id); if (!a) throw new D.UserError('Article not found.', 404); return a; };
router.get('/content/:id', guard('content', 'growth'), (req, res) => {
  const a = getArticle(req);
  const { role, membership } = req.staff;
  const issues = lintAll({ title: a.title, body: a.body });
  const canApprove = (role === 'owner' || role === 'dentist') && membership.qualification;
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
          : canApprove ? html`<form method="post" action="/app/content/${a.id}/approve" class="stack"><label class="check"><input type="checkbox" name="ok" required> <span>I have read this article and it is clinically accurate and suitable for patients.</span></label><div><button class="btn primary" type="submit" ${issues.length ? raw('disabled') : ''}>Approve and publish</button></div></form>`
            : html`<p class="muted">Only a dentist or the owner with a recorded qualification can approve. Add yours in <a href="/app/team">Team</a>.</p>`}</section>`
  }));
});
router.post('/content/:id', guard('content', 'growth'), (req, res) => {
  const a = getArticle(req);
  // Editing live content takes it offline until approved again.
  db.run("UPDATE articles SET title = ?, body = ?, status = 'draft', approved_by = NULL, approved_at = NULL WHERE id = ?", String(req.body.title).trim().slice(0, 140), String(req.body.body).slice(0, 20000), a.id);
  res.flash(a.status === 'approved' ? 'Saved. The article is offline until a dentist approves it again.' : 'Saved.');
  res.redirect(`/app/content/${a.id}`);
});
router.post('/content/:id/approve', guard('content', 'growth'), (req, res) => {
  const a = getArticle(req);
  const { role, membership, user } = req.staff;
  if (!(role === 'owner' || role === 'dentist') || !membership.qualification) throw new D.UserError('Only a qualified dentist can approve.', 403);
  const issues = lintAll({ title: a.title, body: a.body });
  if (issues.length) throw new D.UserError(`Fix the advertising issues first: "${issues[0].match}".`);
  db.run("UPDATE articles SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?", user.id, nowIso(), a.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'article.approve', entity: 'article', entityId: a.id });
  res.flash('Approved and live.');
  res.redirect(`/app/content/${a.id}`);
});
router.post('/content/:id/unpublish', guard('content', 'growth'), (req, res) => {
  const a = getArticle(req);
  db.run("UPDATE articles SET status = 'draft', approved_by = NULL, approved_at = NULL WHERE id = ?", a.id);
  res.flash('Article taken offline.');
  res.redirect(`/app/content/${a.id}`);
});

/* ---------- Team ---------- */
router.get('/team', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const members = db.all(`SELECT m.*, u.name, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.clinic_id = ? ORDER BY m.role, u.name`, clinic.id);
  const roleName = { owner: 'Owner', dentist: 'Dentist', front_desk: 'Front desk' };
  res.send(staffPage(req, {
    title: 'Team',
    body: html`${pageHead('Team', 'Dentist names, qualifications and State Dental Council numbers appear on your public website. Roles control what each person can open.')}
      <div class="stack">${members.map((m) => html`<form method="post" action="/app/team/${m.user_id}" class="panel"><div class="row between"><div><strong>${m.name}</strong> ${chip(roleName[m.role], m.role === 'owner' ? 'accent' : '')} ${m.active ? '' : chip('Inactive', 'alert')}<div class="small muted">${m.email}</div></div></div>
        ${m.role !== 'front_desk' ? html`<div class="form-grid" style="margin-top:12px"><div class="field"><label for="q${m.user_id}">Qualification</label><input id="q${m.user_id}" name="qualification" value="${m.qualification || ''}" placeholder="BDS, MDS (Endodontics)"></div><div class="field"><label for="r${m.user_id}">State Dental Council registration no.</label><input id="r${m.user_id}" name="council_reg" value="${m.council_reg || ''}" placeholder="TN-12345"></div></div>` : ''}
        <div class="row" style="margin-top:12px"><button class="btn sm" type="submit" name="op" value="save">Save</button>${m.user_id !== req.staff.user.id ? html`<button class="btn sm quiet" type="submit" name="op" value="${m.active ? 'deactivate' : 'activate'}">${m.active ? 'Deactivate' : 'Reactivate'}</button>` : ''}</div></form>`)}</div>
      <section class="section"><header><h2>Add a team member</h2></header>
        <form method="post" action="/app/team" class="panel stack"><div class="form-grid"><div class="field"><label for="tn">Name</label><input id="tn" name="name" required></div><div class="field"><label for="te">Email</label><input id="te" name="email" type="email" required></div>
          <div class="field"><label for="tr">Role</label><select id="tr" name="role"><option value="front_desk">Front desk</option><option value="dentist">Dentist</option><option value="owner">Owner</option></select></div>
          <div class="field"><label for="tp">Temporary password</label><input id="tp" name="password" type="text" minlength="8" autocomplete="off"><div class="hint">Share it privately. If this email already has an account, leave it blank and they keep their password.</div></div></div>
          <div><button class="btn primary" type="submit">Add to ${clinic.name}</button></div></form></section>`
  }));
});
router.post('/team', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const email = String(req.body.email || '').trim().toLowerCase();
  const role = ['owner', 'dentist', 'front_desk'].includes(req.body.role) ? req.body.role : 'front_desk';
  db.tx(() => {
    let u = db.get('SELECT id FROM users WHERE email = ?', email);
    const uid = u ? u.id : createUser({ name: req.body.name, email, password: req.body.password });
    if (db.get('SELECT 1 FROM memberships WHERE user_id = ? AND clinic_id = ?', uid, clinic.id)) throw new D.UserError('That person is already on this clinic\'s team.');
    db.run('INSERT INTO memberships (user_id, clinic_id, role) VALUES (?,?,?)', uid, clinic.id, role);
    audit({ clinicId: clinic.id, ...actor(req), action: 'team.add', entity: 'user', entityId: uid, meta: { role } });
  });
  res.flash('Team member added.'); res.redirect('/app/team');
});
router.post('/team/:uid', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const m = db.get('SELECT * FROM memberships WHERE user_id = ? AND clinic_id = ?', req.params.uid, clinic.id);
  if (!m) throw new D.UserError('Team member not found.', 404);
  if (req.body.op === 'deactivate' || req.body.op === 'activate') {
    if (m.user_id === req.staff.user.id) throw new D.UserError('You cannot deactivate yourself.');
    db.run('UPDATE memberships SET active = ? WHERE user_id = ? AND clinic_id = ?', req.body.op === 'activate' ? 1 : 0, m.user_id, clinic.id);
    if (req.body.op === 'deactivate') db.run('DELETE FROM sessions WHERE user_id = ?', m.user_id);
  } else {
    db.run('UPDATE memberships SET qualification = ?, council_reg = ? WHERE user_id = ? AND clinic_id = ?', String(req.body.qualification || '').trim().slice(0, 80) || null, String(req.body.council_reg || '').trim().slice(0, 40) || null, m.user_id, clinic.id);
  }
  audit({ clinicId: clinic.id, ...actor(req), action: 'team.update', entity: 'user', entityId: m.user_id });
  res.flash('Saved.'); res.redirect('/app/team');
});

/* ---------- Settings ---------- */
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
router.get('/settings', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const hours = D.clinicHours(clinic);
  const log = db.all('SELECT * FROM audit_log WHERE clinic_id = ? ORDER BY id DESC LIMIT 40', clinic.id);
  res.send(staffPage(req, {
    title: 'Settings',
    body: html`${pageHead('Settings')}
      <form method="post" action="/app/settings" class="stack">
        <section class="panel stack"><h2>Clinic</h2><div class="form-grid"><div class="field"><label for="n">Name</label><input id="n" name="name" value="${clinic.name}" required></div><div class="field"><label for="ph">Phone</label><input id="ph" name="phone" value="${clinic.phone || ''}"></div><div class="field"><label for="ci">City</label><input id="ci" name="city" value="${clinic.city || ''}"></div><div class="field"><label for="dl">Default message language</label><select id="dl" name="lang">${Object.entries(LANGS).map(([k, v]) => html`<option value="${k}" ${k === clinic.default_lang ? raw('selected') : ''}>${v}</option>`)}</select></div></div>
          <div class="field"><label for="ad">Address</label><textarea id="ad" name="address" rows="2">${clinic.address || ''}</textarea></div></section>
        <section class="panel stack"><h2>Opening hours</h2><p class="muted small">Online booking and the appointment picker use these. Leave a day blank when closed.</p>
          <div class="tablewrap"><table><tbody>${DAYS.map(([d, name]) => html`<tr><td>${name}</td><td><label class="hide" for="o${d}">${name} opens</label><input id="o${d}" name="open${d}" type="time" value="${hours[d]?.[0] || ''}"></td><td><label class="hide" for="c${d}">${name} closes</label><input id="c${d}" name="close${d}" type="time" value="${hours[d]?.[1] || ''}"></td></tr>`)}</tbody></table></div></section>
        <section class="panel stack"><h2>Reminders</h2><div class="form-grid"><div class="field"><label for="sl">Appointment length (minutes)</label><input id="sl" name="slot" type="number" min="10" max="120" step="5" value="${clinic.slot_minutes}"></div><div class="field"><label for="rd">Remind before a sitting (days)</label><input id="rd" name="reminderDays" type="number" min="1" max="7" value="${clinic.reminder_days_before}"></div><div class="field"><label for="po">Post-op check-in after (hours)</label><input id="po" name="postop" type="number" min="6" max="96" value="${clinic.postop_hours}"></div><div class="field"><label for="fr">Average recall visit fee (₹)</label><input id="fr" name="feeRecall" type="number" min="0" step="50" value="${clinic.fee_recall}"><div class="hint">Used to estimate recovered revenue.</div></div></div></section>
        <div><button class="btn primary" type="submit">Save settings</button></div></form>
      <section class="section"><header><h2>Plan</h2></header><div class="panel"><div class="row between"><div><strong>${{ starter: 'Starter', growth: 'Growth', multi: 'Multi-Location' }[clinic.plan]}</strong><div class="small muted">${clinic.message_quota} WhatsApp messages a month included.</div></div>
        <form method="post" action="/app/settings/plan" class="row"><label class="hide" for="pl">Plan</label><select id="pl" name="plan" style="width:auto">${[['starter', 'Starter'], ['growth', 'Growth'], ['multi', 'Multi-Location']].map(([k, v]) => html`<option value="${k}" ${k === clinic.plan ? raw('selected') : ''}>${v}</option>`)}</select><button class="btn" type="submit">Change plan</button></form></div>
        <p class="hint">Billing is not connected yet. Changing the plan unlocks its features immediately and is invoiced manually during the pilot.</p></div></section>
      <section class="section"><header><h2>Activity log</h2><span class="small muted">Who viewed or changed records</span></header>
        <div class="tablewrap"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th></tr></thead><tbody>${log.map((l) => html`<tr><td class="nowrap small">${showDateTime(l.created_at)}</td><td class="small mono">${l.actor_type}${l.actor_id ? ' ' + l.actor_id.slice(0, 8) : ''}</td><td>${l.action}</td><td class="small mono">${l.entity ? `${l.entity} ${String(l.entity_id).slice(0, 10)}` : ''}</td></tr>`)}</tbody></table></div></section>`
  }));
});
router.post('/settings', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const b = req.body;
  const hours = {};
  for (const [d] of DAYS) {
    const o = b[`open${d}`], c = b[`close${d}`];
    if (o && c) { if (o >= c) throw new D.UserError('Closing time must be after opening time.'); hours[d] = [o, c]; }
  }
  const name = String(b.name || '').trim();
  if (!name) throw new D.UserError('Enter the clinic name.');
  db.run(`UPDATE clinics SET name = ?, phone = ?, city = ?, address = ?, default_lang = ?, hours_json = ?, slot_minutes = ?, reminder_days_before = ?, postop_hours = ?, fee_recall = ? WHERE id = ?`,
    name, String(b.phone || '').trim(), String(b.city || '').trim(), String(b.address || '').trim(), Object.keys(LANGS).includes(b.lang) ? b.lang : 'en', JSON.stringify(hours),
    num(b.slot, 10, 120, 'Appointment length'), num(b.reminderDays, 1, 7, 'Reminder days'), num(b.postop, 6, 96, 'Post-op hours'), num(b.feeRecall, 0, 100000, 'Recall fee'), clinic.id);
  audit({ clinicId: clinic.id, ...actor(req), action: 'settings.update' });
  res.flash('Settings saved.'); res.redirect('/app/settings');
});
router.post('/settings/plan', guard('settings'), (req, res) => {
  const plan = ['starter', 'growth', 'multi'].includes(req.body.plan) ? req.body.plan : null;
  if (!plan) throw new D.UserError('Choose a plan.');
  db.run('UPDATE clinics SET plan = ?, message_quota = ? WHERE id = ?', plan, { starter: 500, growth: 1500, multi: 1500 }[plan], req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'plan.change', meta: { plan } });
  res.flash('Plan updated.'); res.redirect('/app/settings');
});

/* ---------- Multi-location ---------- */
router.get('/locations', guard('settings'), (req, res) => {
  const { user, clinic } = req.staff;
  const owned = db.all(`SELECT c.* FROM clinics c JOIN memberships m ON m.clinic_id = c.id WHERE m.user_id = ? AND m.role = 'owner' AND m.active = 1 ORDER BY c.name`, user.id);
  const since = addDays(nowIso(), -30);
  const rows = owned.map((c) => ({ c, r: D.report(c.id, since), open: db.get('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL', c.id).n }));
  const totalRev = rows.reduce((s, x) => s + x.r.revenue, 0);
  res.send(staffPage(req, {
    title: 'All locations',
    body: html`${pageHead('All locations', 'Compare your clinics over the last 30 days. Each clinic manager only sees their own clinic.')}
      <div class="stats"><div class="stat"><span class="label">Locations</span><b>${rows.length}</b></div><div class="stat good"><span class="label">Recovered, all clinics</span><b>${rupees(totalRev)}</b></div><div class="stat"><span class="label">Open calls</span><b>${rows.reduce((s, x) => s + x.open, 0)}</b></div></div>
      <div class="tablewrap" style="margin-top:22px"><table><thead><tr><th>Clinic</th><th class="right">Appointments</th><th class="right">No-show rate</th><th class="right">Recalls converted</th><th class="right">Treatment completion</th><th class="right">Recovered</th><th class="right">Open calls</th></tr></thead><tbody>
        ${rows.map(({ c, r, open }) => html`<tr><td><strong>${c.name}</strong><div class="small muted">${c.city || ''}</div></td><td class="right num">${r.appts}</td><td class="right num">${r.done + r.noShow ? Math.round(r.noShowRate * 100) + '%' : '–'}</td><td class="right num">${r.recallsConverted}</td><td class="right num">${r.started ? Math.round(r.completed / r.started * 100) + '%' : '–'}</td><td class="right num">${rupees(r.revenue)}</td><td class="right num">${open}</td></tr>`)}</tbody></table></div>
      <section class="section"><header><h2>Add a location</h2></header>
        ${planAllows(clinic, 'multi') ? html`<form method="post" action="/app/locations" class="panel stack"><div class="form-grid"><div class="field"><label for="ln">Clinic name</label><input id="ln" name="name" required></div><div class="field"><label for="lc">City</label><input id="lc" name="city" required></div><div class="field"><label for="lp">Phone</label><input id="lp" name="phone"></div></div><div><button class="btn primary" type="submit">Add location</button></div></form>` : html`<div class="callout info">Multiple locations are part of the Multi-Location plan. Change the plan in <a href="/app/settings">Settings</a>.</div>`}</section>`
  }));
});
router.post('/locations', guard('settings'), (req, res) => {
  const { clinic, user } = req.staff;
  if (!planAllows(clinic, 'multi')) throw new D.UserError('Multiple locations need the Multi-Location plan.', 402);
  const out = createClinic({ orgId: clinic.org_id, name: String(req.body.name).trim(), city: String(req.body.city || '').trim(), phone: String(req.body.phone || '').trim(), plan: 'multi', ownerUserId: user.id });
  db.run('UPDATE clinics SET message_quota = 1500 WHERE id = ?', out.clinicId);
  audit({ clinicId: out.clinicId, ...actor(req), action: 'clinic.create' });
  res.flash('Location added. Switch to it from the clinic menu to finish setup.'); res.redirect('/app/locations');
});
