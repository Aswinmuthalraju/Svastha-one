/** The admin workspace: setup, branding, website, templates, import, compliance, plan, branches, deletions. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, chip, rupees, planAllows, clinicLogo, ACCENTS, subNav, settingsSubNav } from '../views/layout.js';
import { showDateTime, showLocalDate, localDate, addMonthsDate, nowIso } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { id } from '../lib/ids.js';
import { TEMPLATES, LANGS, renderTemplate } from '../lib/templates.js';
import { templatesOff } from '../lib/whatsapp/index.js';
import { lintAll, siteReadiness, RULES } from '../lib/compliance.js';
import { fromDataUrl, saveFile, removeFile } from '../lib/files.js';
import { parseCsv, toCsv } from '../lib/csv.js';
import { renderPdf } from '../lib/pdf.js';
import { PLANS, quote } from '../lib/pricing.js';
import { createClinic, addMembership } from '../bootstrap.js';
import { setupChecklist } from '../services/setup.js';
import { deleteRecord, erasePatientAsAdmin, checkReason } from '../services/deletion.js';
import { planSummary, branchIndex } from './app-settings.js';
import { config } from '../config.js';
import { Router, by, back, text, num } from './util.js';
import fs from 'node:fs';
import path from 'node:path';

export const router = Router();

function setupNav(req) {
  const { clinic, can } = req.staff;
  return html`${settingsSubNav(req)}${subNav(req, [
    { href: '/app/setup', label: 'Setup checklist', exact: true },
    { href: '/app/setup/branding', label: 'Branding' },
    planAllows(clinic, 'website') && { href: '/app/setup/website', label: 'Website' },
    { href: '/app/setup/templates', label: 'Templates' },
    { href: '/app/setup/import', label: 'Import' },
    { href: '/app/setup/compliance', label: 'Compliance check' },
    { href: '/app/setup/plan', label: 'Plan and branches' },
    can('delete') && { href: '/app/setup/deletions', label: 'Deletion log' }
  ])}`;
}

/* ---------- checklist ---------- */
router.get('/setup', guard('setup'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const items = setupChecklist(clinic);
  const left = items.filter((i) => !i.done).length;
  res.send(staffPage(req, {
    title: t('Setup checklist'),
    body: html`${setupNav(req)}${pageHead(t('Setup checklist'), `${items.length - left} of ${items.length} done`, clinic.setup_done_at ? chip('Setup complete', 'ok') : '')}
      <section class="panel"><ul class="checklist">${items.map((s) => html`<li class="${s.done ? 'yes' : 'no'}"><span class="mark">${s.done ? '✓' : '·'}</span><span><a href="${s.href}">${s.label}</a></span></li>`)}</ul></section>
      <form method="post" action="/app/setup/complete" style="margin-top:16px"><input type="hidden" name="done" value="${clinic.setup_done_at ? '0' : '1'}"><button class="btn ${clinic.setup_done_at ? 'quiet' : 'primary'}" type="submit">${clinic.setup_done_at ? 'Reopen setup' : 'Mark setup complete'}</button></form>
      <p class="hint">Marking setup complete hides the checklist from the owner's Today screen.</p>`
  }));
});
router.post('/setup/complete', guard('setup'), (req, res) => {
  db.run('UPDATE clinics SET setup_done_at = ? WHERE id = ?', req.body.done === '1' ? nowIso() : null, req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'setup.complete', meta: { done: req.body.done } });
  res.redirect('/app/setup');
});

/* ---------- branding ---------- */
router.get('/setup/branding', guard('setup'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  res.send(staffPage(req, {
    title: t('Branding'),
    body: html`${setupNav(req)}${pageHead(t('Branding'), 'Logo, colour and tagline appear on the greeting screen, the app, the website and printed documents.')}
      <form method="post" action="/app/setup/branding" class="panel stack">${clinic.logo_path ? html`<div class="row">${clinicLogo(clinic, 'logo big')}<label class="check"><input type="checkbox" name="remove" value="1"> <span>Remove logo</span></label></div>` : ''}
        <div class="field"><label for="logofile">Logo <span class="opt">PNG or JPG under 400 KB</span></label><input id="logofile" type="file" accept="image/png,image/jpeg" data-dataurl="#logo" data-max="400000"><input type="hidden" id="logo" name="logo"></div>
        <fieldset class="swatches"><legend>Accent colour</legend>${Object.entries(ACCENTS).map(([k, v]) => html`<label class="swatch accent-${k}"><input type="radio" name="accent" value="${k}" ${k === clinic.accent ? raw('checked') : ''}><span></span>${v}</label>`)}</fieldset>
        <div class="field"><label for="tg">Tagline <span class="opt">optional, factual</span></label><input id="tg" name="tagline" maxlength="120" value="${clinic.tagline || ''}"></div><div><button class="btn primary" type="submit">${t('Save')}</button></div></form>`
  }));
});
router.post('/setup/branding', guard('setup'), (req, res) => {
  const { clinic } = req.staff; const b = req.body;
  const tagline = text(b.tagline);
  const issues = lintAll({ tagline });
  if (issues.length) throw new D.UserError(`The tagline breaks the advertising guidance: "${issues[0].match}".`);
  let logoPath = clinic.logo_path, mime = clinic.logo_mime;
  if (b.logo) {
    const img = fromDataUrl(b.logo, { maxBytes: 400_000 });
    if (!img) throw new D.UserError('The logo must be a PNG or JPG under 400 KB.');
    logoPath = saveFile(clinic.id, img.buf); mime = img.mime;
  } else if (b.remove) { logoPath = null; mime = null; }
  db.run('UPDATE clinics SET logo_path = ?, logo_mime = ?, accent = ?, tagline = ? WHERE id = ?', logoPath, mime, ACCENTS[b.accent] ? b.accent : clinic.accent, tagline || null, clinic.id);
  if (clinic.logo_path && clinic.logo_path !== logoPath) removeFile(clinic.logo_path);
  audit({ clinicId: clinic.id, ...actor(req), action: 'branding.update' });
  res.flash('Branding saved.'); res.redirect('/app/setup/branding');
});

/* ---------- website (Discover) ---------- */
const getSite = (clinicId) => {
  const s = db.get('SELECT * FROM sites WHERE clinic_id = ?', clinicId) || {};
  let services = []; try { services = JSON.parse(s.services_json || '[]'); } catch { /* empty */ }
  return { ...s, services };
};
const GBP = ['Name, address and phone match the website', 'Opening hours and holidays are correct', 'Services listed without superlatives or offers', 'Booking link points to this clinic\'s booking page', 'Real clinic photos, refreshed every 3 months', 'Reviews answered calmly and factually. Never ask for or reward a review'];

router.get('/setup/website', guard('setup', 'website'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const site = getSite(clinic.id);
  const rows = [...site.services, ...Array.from({ length: Math.max(0, 8 - site.services.length) }, () => ({}))];
  const ready = siteReadiness({ clinic, doctors: D.dentists(clinic.id), services: site.services, about: site.about || '' });
  res.send(staffPage(req, {
    title: t('Website'),
    body: html`${setupNav(req)}${pageHead(t('Website'), 'A factual public page with doctor credentials, services, fee ranges and online booking.',
      html`<a class="btn" href="/c/${clinic.slug}" target="_blank" rel="noopener">${site.published ? 'View live site' : 'Preview'}</a>`)}
      <div class="two-col"><form method="post" action="/app/setup/website" class="stack">
        <div class="field"><label for="about">About the clinic</label><textarea id="about" name="about" rows="5" maxlength="1500" placeholder="Where you are, what you treat, who your dentists are. Facts only.">${site.about || ''}</textarea></div>
        <fieldset class="boxed"><legend class="label">Services and fee ranges (₹)</legend><div class="tablewrap"><table class="lines"><thead><tr><th>Service</th><th>From</th><th>To</th></tr></thead><tbody>
          ${rows.map((s, i) => html`<tr><td><input aria-label="Service ${i + 1}" name="name" value="${s.name || ''}" placeholder="${['Check-up and cleaning', 'Root canal treatment', 'Dental implant'][i] || ''}"></td><td><input aria-label="Fee from ${i + 1}" name="fee_min" type="number" min="0" value="${s.fee_min ?? ''}"></td><td><input aria-label="Fee to ${i + 1}" name="fee_max" type="number" min="0" value="${s.fee_max ?? ''}"></td></tr>`)}</tbody></table></div></fieldset>
        <div class="field"><label for="maps">Google Maps link <span class="opt">optional</span></label><input id="maps" name="maps" type="url" value="${site.google_maps_url || ''}" placeholder="https://maps.google.com/..."></div>
        <label class="check"><input type="checkbox" name="published" value="1" ${site.published ? raw('checked') : ''}> <span>Publish the site at <span class="mono">/c/${clinic.slug}</span>. Publishing is only possible when every compliance check passes.</span></label>
        <div><button class="btn primary" type="submit">${t('Save')}</button></div></form>
      <aside class="stack"><div class="panel"><h3>Compliance checklist</h3><p class="small muted" style="margin:4px 0 8px">A guidance checklist from the advertising advisory and code of ethics. It is not legal advice. ${chip('Lawyer review pending', 'warn')}</p>
        <ul class="checklist">${ready.checks.map((c) => html`<li class="${c.ok ? 'yes' : 'no'}"><span class="mark">${c.ok ? '✓' : '!'}</span><span>${c.label}${c.ok ? '' : html`<br><span class="small muted">${c.hint}</span>`}</span></li>`)}</ul></div>
        <div class="panel"><h3>Google Business Profile upkeep</h3><ul class="small ticks">${GBP.map((x) => html`<li>${x}</li>`)}</ul></div>
        <div class="panel"><h3>What we never publish</h3><ul class="small">${RULES.map((r) => html`<li>${r.label}</li>`)}</ul></div></aside></div>`
  }));
});
router.post('/setup/website', guard('setup', 'website'), (req, res) => {
  const { clinic } = req.staff;
  const arr = (k) => [].concat(req.body[k] ?? []);
  const services = arr('name').map((n, i) => ({ name: String(n).trim().slice(0, 80), fee_min: arr('fee_min')[i] === '' ? NaN : Number(arr('fee_min')[i]), fee_max: arr('fee_max')[i] === '' ? NaN : Number(arr('fee_max')[i]) }))
    .filter((s) => s.name).map((s) => ({ ...s, fee_min: Number.isFinite(s.fee_min) ? s.fee_min : null, fee_max: Number.isFinite(s.fee_max) ? s.fee_max : null }));
  const about = String(req.body.about || '').slice(0, 1500);
  const maps = String(req.body.maps || '').trim();
  if (maps && !/^https:\/\/(www\.google\.[a-z.]+\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(maps)) throw new D.UserError('Use a Google Maps link that starts with https://');
  const ready = siteReadiness({ clinic, doctors: D.dentists(clinic.id), services: services.map((s) => ({ ...s, fee_min: s.fee_min ?? NaN, fee_max: s.fee_max ?? NaN })), about });
  const wantPublish = req.body.published === '1';
  const publish = wantPublish && ready.ready;
  db.run('UPDATE sites SET about = ?, services_json = ?, google_maps_url = ?, published = ?, updated_at = ? WHERE clinic_id = ?', about, JSON.stringify(services), maps || null, publish ? 1 : 0, nowIso(), clinic.id);
  audit({ clinicId: clinic.id, ...actor(req), action: publish ? 'site.publish' : 'site.save' });
  if (wantPublish && !publish) res.flash('Saved, but not published. Fix the items marked in the checklist first.', 'error');
  else res.flash(publish ? 'Saved and published.' : 'Saved. The site is not public.');
  res.redirect('/app/setup/website');
});

/* ---------- message templates ---------- */
const SWITCHABLE = Object.keys(TEMPLATES).filter((k) => !['otp', 'staff_daily'].includes(k) && !k.startsWith('rx_') && !k.startsWith('postop_flagged'));
const TEMPLATE_NAMES = { sitting_reminder: 'Sitting reminder', sitting_confirmed: 'Confirmation reply', reschedule_ack: 'Reschedule reply', appt_confirmation: 'Booking confirmation', appt_reminder: 'Day-before reminder', recall_nudge: 'Recall nudge', recall_link: 'Recall booking link', recall_snooze: 'Recall snooze reply', postop_checkin: 'Post-op check-in', postop_ok: 'Post-op fine reply', queue_next: 'You are next', welcome_optin: 'Welcome and opt-out notice', lab_report_ready: 'Lab report ready', consent_link: 'Consent signing link', booking_link: 'Booking link' };
const SAMPLE = { name: 'Meera', clinic: '', when: 'Tue, 12 May, 10:30 am', what: 'root canal', n: 2, total: 3, link: 'https://example.in/book' };

router.get('/setup/templates', guard('setup'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const off = templatesOff(clinic);
  res.send(staffPage(req, {
    title: t('Templates'),
    body: html`${setupNav(req)}${pageHead(t('Templates'), 'Every message is about the patient\'s own care. Register these as utility templates with your WhatsApp provider. Hindi and Tamil wording needs native review.')}
      <form method="post" action="/app/setup/templates" class="stack">${SWITCHABLE.map((k) => html`<div class="panel"><label class="check"><input type="checkbox" name="on" value="${k}" ${off.includes(k) ? '' : raw('checked')}> <strong>${TEMPLATE_NAMES[k] || k}</strong></label>
        <details style="margin-top:8px"><summary class="small">Show wording</summary><div class="three-col" style="margin-top:8px">${Object.keys(LANGS).map((l) => html`<div><div class="label">${LANGS[l]}</div><p class="bub out pre" lang="${l}">${renderTemplate(k, l, { ...SAMPLE, clinic: clinic.name })}</p></div>`)}</div></details></div>`)}
        <p class="hint">Symptom acknowledgements, sign-in codes and receptionist answers are always on. Turn the receptionist off in Settings, Reminders.</p>
        <div><button class="btn primary" type="submit">Save templates</button></div></form>`
  }));
});
router.post('/setup/templates', guard('setup'), (req, res) => {
  const on = new Set([].concat(req.body.on ?? []));
  db.run('UPDATE clinics SET templates_off = ? WHERE id = ?', JSON.stringify(SWITCHABLE.filter((k) => !on.has(k))), req.staff.clinic.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'templates.save' });
  res.flash('Templates saved.'); res.redirect('/app/setup/templates');
});

/* ---------- import ---------- */
const IMPORT_COLS = ['name', 'phone', 'language', 'last_visit', 'whatsapp_consent'];
router.get('/setup/import/template.csv', guard('setup'), (_req, res) => {
  res.type('text/csv').set('Content-Disposition', 'attachment; filename="svastha-import-template.csv"')
    .send(toCsv([IMPORT_COLS, ['Meera Krishnan', '9840012345', 'en', '2026-05-12', 'yes'], ['Ravi Iyer', '9840099999', 'ta', '', 'no']]));
});
router.get('/setup/import', guard('setup'), (req, res) => {
  const t = req.t;
  res.send(staffPage(req, {
    title: t('Import'),
    body: html`${setupNav(req)}${pageHead(t('Import'), 'Bring the existing patient list from any software. Export it as CSV (from Excel: Save As, CSV), match the columns, and paste or choose the file.')}
      <div class="two-col"><form method="post" action="/app/setup/import" class="stack panel">
        <div class="field"><label for="file">Choose a CSV file</label><input id="file" type="file" accept=".csv,text/csv" data-fill="#csv"></div>
        <div class="field"><label for="csv">Or paste the rows</label><textarea id="csv" name="csv" rows="10" required spellcheck="false" placeholder="${IMPORT_COLS.join(',')}"></textarea></div>
        <label class="check"><input type="checkbox" name="confirm" required> <span>Where the file says <span class="mono">yes</span> for WhatsApp consent, the patient agreed to receive reminders about their care.</span></label>
        <div><button class="btn primary" type="submit">Import patients</button></div></form>
        <div class="stack"><div class="panel"><h3>Columns</h3><dl class="kv" style="margin-top:10px"><dt class="mono">name</dt><dd>Required</dd><dt class="mono">phone</dt><dd>Required. 10-digit Indian mobile</dd><dt class="mono">language</dt><dd>en, hi or ta. Defaults to ${req.staff.clinic.default_lang}</dd><dt class="mono">last_visit</dt><dd>YYYY-MM-DD. Sets recall dates</dd><dt class="mono">whatsapp_consent</dt><dd>yes or no</dd></dl><p style="margin-top:12px"><a class="btn sm" href="/app/setup/import/template.csv">Download template</a></p></div>
          ${planAllows(req.staff.clinic, 'retention') ? html`<div class="callout info">Patients whose recall is more than 30 days overdue go straight onto the <strong>lapsed</strong> list under Call today.</div>` : ''}</div></div>`
  }));
});
router.post('/setup/import', guard('setup'), (req, res) => {
  const { clinic } = req.staff;
  if (!req.body.confirm) throw new D.UserError('Confirm the consent statement.');
  const rows = parseCsv(req.body.csv || '');
  if (rows.length < 2) throw new D.UserError('Add a header row and at least one patient.');
  if (rows.length > 5001) throw new D.UserError('Import up to 5,000 patients at a time.');
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  if (!head.includes('name') || !head.includes('phone')) throw new D.UserError('The first row must include name and phone columns.');
  const col = (r, k) => (r[head.indexOf(k)] ?? '').trim();
  const rules = db.all('SELECT * FROM recall_rules WHERE clinic_id = ? AND active = 1 ORDER BY interval_months', clinic.id);
  const today = localDate();
  let created = 0, lapsed = 0; const skipped = [];
  db.tx(() => {
    rows.slice(1).forEach((r, i) => {
      try {
        const p = D.createPatient(clinic, { name: col(r, 'name'), phone: col(r, 'phone'), lang: col(r, 'language') || clinic.default_lang, optIn: /^(yes|y|true|1)$/i.test(col(r, 'whatsapp_consent')) }, { actor: actor(req), source: 'import' });
        created++;
        const lv = col(r, 'last_visit');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(lv) || Number.isNaN(Date.parse(lv)) || lv > today) return;
        db.run('UPDATE patients SET last_visit_on = ? WHERE id = ?', lv, p.id);
        let called = false;
        for (const rule of rules) {
          const due = addMonthsDate(lv, rule.interval_months);
          const overdue = (Date.parse(today) - Date.parse(due)) / 86400e3 > 30;
          const rid = id('rl_');
          if (!overdue) { db.run('INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on) VALUES (?,?,?,?,?)', rid, clinic.id, p.id, rule.id, due); continue; }
          db.run("INSERT INTO recalls (id, clinic_id, patient_id, rule_id, due_on, status, lapsed_at) VALUES (?,?,?,?,?,'lapsed',?)", rid, clinic.id, p.id, rule.id, due, nowIso());
          if (!called && D.openTask(clinic.id, p.id, 'lapsed_recall', 'recall', rid, `${rule.label} was due ${showLocalDate(due)}. Last visit ${showLocalDate(lv)}. Win them back.`)) { called = true; lapsed++; }
        }
      } catch (e) { if (e instanceof D.UserError) skipped.push(`Row ${i + 2}: ${e.message}`); else throw e; }
    });
  });
  audit({ clinicId: clinic.id, ...actor(req), action: 'patients.import', meta: { created, skipped: skipped.length } });
  res.flash(`Imported ${created} patients. ${lapsed ? `${lapsed} lapsed patients are on Call today. ` : ''}${skipped.length ? `Skipped ${skipped.length}: ${skipped.slice(0, 3).join(' ')}` : ''}`, skipped.length && !created ? 'error' : 'ok');
  res.redirect('/app/patients');
});

/* ---------- compliance checklist audit (paste existing website, social or Google text) ---------- */
const FIX = { testimonial: 'Remove patient reviews, ratings and quotes.', 'before-after': 'Remove before and after images and galleries.', superlative: 'Replace comparative claims with facts: qualifications, registration, services.', guarantee: 'Remove promises about results or pain.', inducement: 'Remove offers, discounts, free services and urgency.', 'referral-reward': 'Remove any reward for referring patients.', 'drug-claim': 'Remove cure and drug claims.', 'procedure-video': 'Remove procedure recordings and live broadcasts.' };
const auditFindings = (b) => lintAll({ website: String(b.website || ''), instagram: String(b.instagram || ''), 'google profile': String(b.google || '') });
router.get('/setup/compliance', guard('setup'), (req, res) => res.send(staffPage(req, compliancePage(req, {}, null))));
function compliancePage(req, values, found) {
  const t = req.t;
  const area = (k, label) => html`<div class="field"><label for="c-${k}">${label}</label><textarea id="c-${k}" name="${k}" rows="6" maxlength="20000">${values[k] || ''}</textarea></div>`;
  return { title: t('Compliance check'), body: html`${setupNav(req)}${pageHead(t('Compliance check'), 'Paste the text from the clinic\'s website, Instagram and Google profile. You get a written list of what to fix. A guidance checklist, not legal advice. Images and videos must be checked by eye.')}
    <form method="post" action="/app/setup/compliance" class="panel stack">${area('website', 'Website text')}${area('instagram', 'Instagram bio and captions')}${area('google', 'Google profile description and posts')}<div class="row"><button class="btn primary" type="submit">Check text</button><button class="btn" type="submit" name="pdf" value="1">Download remediation list (PDF)</button></div></form>
    ${found ? html`<section class="section"><header><h2>${found.length ? `${found.length} item${found.length > 1 ? 's' : ''} to fix` : 'No known issue found'}</h2></header>${found.length ? html`<ul class="list">${found.map((f) => html`<li><span><strong>"${f.match}"</strong> in ${f.field}<br><span class="small muted">${f.label} · ${f.source}. ${FIX[f.rule] || ''}</span></span></li>`)}</ul>` : html`<div class="callout info">A pass means no known phrase was found. It is not a legal clearance.</div>`}</section>` : ''}` };
}
router.post('/setup/compliance', guard('setup'), async (req, res) => {
  const found = auditFindings(req.body);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'compliance.check', meta: { findings: found.length } });
  if (req.body.pdf !== '1') return res.send(staffPage(req, compliancePage(req, req.body, found)));
  const pdf = await renderPdf({ clinic: req.staff.clinic, title: 'Advertising compliance checklist', subtitle: 'Guidance only, not legal advice. Text checked automatically; images and videos need a manual review.', blocks: [
    ...(found.length ? [{ h: 'To fix' }, { list: found.map((f) => `"${f.match}" (${f.field}): ${f.label}. ${FIX[f.rule] || ''}`) }] : [{ p: 'No known issue was found in the text supplied.' }]),
    { h: 'Check by eye' }, { list: ['No before and after photos', 'No patient testimonials or review screenshots', 'No procedure recordings', 'No non-dentist influencer promotion', 'Dentist names, qualifications and registration numbers shown'] }] });
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="compliance-checklist.pdf"' }).end(pdf);
});

/* ---------- plan and branches ---------- */
router.get('/setup/plan', guard('setup'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const branches = db.all('SELECT * FROM clinics WHERE org_id = ? ORDER BY created_at, rowid', clinic.org_id);
  const flag = (k, label) => html`<label class="check"><input type="checkbox" name="${k}" value="1" ${clinic[k] ? raw('checked') : ''}> <span>${label}</span></label>`;
  res.send(staffPage(req, {
    title: t('Plan and branches'),
    body: html`${setupNav(req)}${pageHead(t('Plan and branches'), `Changes apply to ${clinic.name}.`)}
      <div class="two-col"><form method="post" action="/app/setup/plan" class="panel stack"><h2>Plan override</h2>
        <div class="field"><label for="pl">Plan</label><select id="pl" name="plan">${Object.entries(PLANS).map(([k, p]) => html`<option value="${k}" ${k === clinic.plan ? raw('selected') : ''}>${p.name}: ${rupees(quote({ plan: k, branchIndex: branchIndex(clinic), founding: !!clinic.founding }).monthly)} a month before GST</option>`)}</select></div>
        <div class="field"><label for="bc">Billing</label><select id="bc" name="billing_cycle"><option value="monthly">Monthly</option><option value="yearly" ${clinic.billing_cycle === 'yearly' ? raw('selected') : ''}>Yearly (10 months for 12)</option></select></div>
        ${flag('founding', 'Founding clinic price (first branch)')}${flag('discover', 'Discover add-on')}${flag('studio', 'Studio add-on')}
        <div class="form-grid"><div class="field"><label for="tr">Trial ends</label><input id="tr" name="trial_ends_on" type="date" value="${clinic.trial_ends_on || ''}"></div><div class="field"><label for="mq">Messages included a month</label><input id="mq" name="message_quota" type="number" min="0" max="100000" value="${clinic.message_quota}"></div></div>
        <div><button class="btn primary" type="submit">Save plan</button></div></form>
      <div class="stack">${planSummary(clinic)}</div></div>
      <section class="section"><header><h2>Branches</h2></header><ul class="list">${branches.map((c, i) => html`<li><span><strong>${c.name}</strong><br><span class="small muted">${c.city || ''} · ${PLANS[c.plan].name} · ${rupees(quote({ plan: c.plan, branchIndex: i, founding: !!c.founding }).monthly)} a month before GST</span></span>
        ${branches.length > 1 && c.id !== clinic.id && req.staff.memberships.some((m) => m.clinic_id === c.id && m.role === 'admin') ? html`<details class="del"><summary class="btn sm danger">Delete branch</summary><form method="post" action="/app/setup/branches/${c.id}/delete" class="panel stack"><p class="small">Deletes all patients, records, bills and history of this branch. This cannot be undone. Export what must be kept first.</p><div class="field"><label for="dn-${c.id}">Type the branch name to confirm</label><input id="dn-${c.id}" name="confirmName" required autocomplete="off"></div><div class="field"><label for="dr-${c.id}">Reason</label><input id="dr-${c.id}" name="reason" required minlength="5"></div><button class="btn sm danger" type="submit">Delete branch permanently</button></form></details>` : c.id === clinic.id ? chip('Current') : ''}</li>`)}</ul>
        <form method="post" action="/app/setup/branches" class="panel stack" style="margin-top:12px"><h3>Add a branch</h3><div class="form-grid"><div class="field"><label for="ln">Clinic name</label><input id="ln" name="name" required></div><div class="field"><label for="lc">City</label><input id="lc" name="city" required></div><div class="field"><label for="lp">Phone</label><input id="lp" name="phone"></div></div><p class="hint">Costs ${rupees(quote({ plan: clinic.plan, branchIndex: branches.length }).monthly)} a month before GST on ${PLANS[clinic.plan].name}. The current owners and admins are added to it.</p><div><button class="btn primary" type="submit">Add branch</button></div></form></section>`
  }));
});
router.post('/setup/plan', guard('setup'), (req, res) => {
  const b = req.body, c = req.staff.clinic;
  if (!PLANS[b.plan]) throw new D.UserError('Choose a plan.');
  const trial = /^\d{4}-\d{2}-\d{2}$/.test(b.trial_ends_on || '') ? b.trial_ends_on : null;
  db.run('UPDATE clinics SET plan = ?, billing_cycle = ?, founding = ?, discover = ?, studio = ?, trial_ends_on = ?, message_quota = ? WHERE id = ?',
    b.plan, b.billing_cycle === 'yearly' ? 'yearly' : 'monthly', b.founding ? 1 : 0, b.discover ? 1 : 0, b.studio ? 1 : 0, trial, num(b.message_quota, 0, 100000, 'Messages'), c.id);
  audit({ clinicId: c.id, ...actor(req), action: 'plan.change', meta: { plan: b.plan, discover: !!b.discover, founding: !!b.founding } });
  res.flash('Plan saved.'); res.redirect('/app/setup/plan');
});
router.post('/setup/branches', guard('setup'), (req, res) => {
  const { clinic } = req.staff;
  const name = text(req.body.name, 80);
  if (!name) throw new D.UserError('Enter the branch name.');
  const out = db.tx(() => {
    const c = createClinic({ orgId: clinic.org_id, name, city: text(req.body.city, 60), phone: text(req.body.phone, 20), plan: clinic.plan });
    db.run('UPDATE clinics SET accent = ?, discover = ?, default_lang = ? WHERE id = ?', clinic.accent, clinic.discover, clinic.default_lang, c.clinicId);
    for (const m of db.all("SELECT * FROM memberships WHERE clinic_id = ? AND role IN ('admin','owner') AND active = 1", clinic.id))
      addMembership(m.user_id, c.clinicId, m.role, { qualification: m.qualification, councilReg: m.council_reg, isDentist: !!m.is_dentist });
    return c;
  });
  audit({ clinicId: out.clinicId, ...actor(req), action: 'clinic.create' });
  res.flash('Branch added. Switch to it from the clinic menu to finish setup.'); res.redirect('/app/setup/plan');
});
router.post('/setup/branches/:id/delete', guard('setup'), (req, res) => {
  const { clinic, memberships } = req.staff;
  const target = D.getClinic(req.params.id);
  if (!target || target.org_id !== clinic.org_id || !memberships.some((m) => m.clinic_id === target.id && m.role === 'admin')) throw new D.UserError('Branch not found.', 404);
  if (target.id === clinic.id) throw new D.UserError('Switch to another branch before deleting this one.');
  if (text(req.body.confirmName, 80).toLowerCase() !== target.name.toLowerCase()) throw new D.UserError('Type the branch name exactly to confirm.');
  const reason = checkReason(req.body.reason);
  db.tx(() => {
    db.run('DELETE FROM counters WHERE clinic_id = ?', target.id);
    db.run('DELETE FROM clinics WHERE id = ?', target.id);
    audit({ clinicId: clinic.id, ...actor(req), action: 'record.delete', entity: 'clinic', entityId: target.id, meta: { reason, name: target.name } });
  });
  fs.rmSync(path.join(config.filesDir, target.id), { recursive: true, force: true });
  res.flash('Branch deleted.'); res.redirect('/app/setup/plan');
});

/* ---------- deletion (admin only) ---------- */
router.post('/delete/:type/:id', guard('delete'), (req, res) => {
  const { patientId } = deleteRecord(req.staff.clinic, req.params.type, req.params.id, req.body.reason, by(req));
  res.flash('Deleted. The reason is in the deletion log.');
  // The page we came from may have been the record itself.
  const from = back(req, '/app');
  res.redirect(from.includes(req.params.id) ? (patientId ? `/app/patients/${patientId}` : '/app') : from);
});
router.post('/patients/:id/erase', guard('delete'), (req, res) => {
  erasePatientAsAdmin(req.staff.clinic, req.params.id, req.body, by(req));
  res.flash('Patient data erased.');
  res.redirect('/app/patients');
});
router.get('/setup/deletions', guard('delete'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const rows = db.all("SELECT a.*, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id WHERE a.clinic_id = ? AND a.action IN ('record.delete','patient.erase','erasure.approve','setup.complete','plan.change','branding.update','clinic.create','patients.import') ORDER BY a.id DESC LIMIT 200", clinic.id);
  const meta = (r) => { try { return JSON.parse(r.meta) || {}; } catch { return {}; } };
  res.send(staffPage(req, {
    title: t('Deletion log'),
    body: html`${setupNav(req)}${pageHead(t('Deletion log'), 'Every deletion and setup change, with who did it and why.')}
      ${rows.length ? html`<div class="tablewrap"><table class="cards"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Reason</th></tr></thead><tbody>${rows.map((r) => html`<tr><td class="small" data-th="When">${showDateTime(r.created_at)}</td><td data-th="Who">${r.name || r.actor_type}</td><td data-th="Action">${r.action}</td><td class="small mono" data-th="Record">${r.entity ? `${r.entity} ${String(r.entity_id).slice(0, 12)}` : ''}</td><td data-th="Reason">${meta(r).reason || ''}</td></tr>`)}</tbody></table></div>` : empty('Nothing yet', '')}`
  }));
});
