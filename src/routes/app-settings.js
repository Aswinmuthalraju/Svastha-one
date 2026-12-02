/** Clinic settings (owner, admin), the team, and each person's own settings. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, chip, rupees, roleChip, planAllows, settingsSubNav } from '../views/layout.js';
import { showDateTime, showDateYear } from '../lib/dates.js';
import { actor, audit } from '../lib/audit.js';
import { LANGS } from '../lib/templates.js';
import { UI_LANGS, tamilAvailable } from '../lib/i18n.js';
import { usageThisMonth } from '../lib/whatsapp/index.js';
import { createUser, addMembership } from '../bootstrap.js';
import { ROLE_LABEL, ROLE_HELP, ROLE_ORDER, canApprove, isClinician } from '../lib/roles.js';
import { PLANS, EXTRAS, TERMS, DISCOVER, FAIR_USE, FOUNDING_NOTE, quote, withGst } from '../lib/pricing.js';
import { hashPassword, verifyPassword } from '../lib/auth.js';
import { normalizePhone } from '../lib/phone.js';
import { chatsThisMonth } from '../services/receptionist.js';
import { config } from '../config.js';
import { Router, num, text } from './util.js';

export const router = Router();
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];

/* ================= clinic settings, one section per tab ================= */
const TABS = [['profile', 'Clinic profile'], ['hours', 'Hours and slots'], ['reminders', 'Reminders'], ['plan', 'Plan and billing'], ['activity', 'Activity log']];

export const branchIndex = (clinic) => db.all('SELECT id FROM clinics WHERE org_id = ? ORDER BY created_at, rowid', clinic.org_id).findIndex((c) => c.id === clinic.id);
export function storageUsed(clinicId) { return db.get('SELECT COALESCE(SUM(size),0) AS n FROM documents WHERE clinic_id = ?', clinicId).n; }
const meter = (label, used, limit, unit = '') => { const pct = Math.min(100, Math.round((used / limit) * 100)); return html`<div><div class="row between small"><span>${label}</span><span class="mono num">${used}${unit} of ${limit}${unit}</span></div><div class="meter ${pct >= 70 ? 'warn' : ''}"><i style="width:${pct}%"></i></div></div>`; };

export function planSummary(clinic) {
  const index = branchIndex(clinic);
  const q = quote({ plan: clinic.plan, branchIndex: index, founding: !!clinic.founding, cycle: clinic.billing_cycle });
  const staff = db.get("SELECT COUNT(*) AS n FROM memberships WHERE clinic_id = ? AND active = 1 AND role != 'admin'", clinic.id).n;
  const doctors = D.dentists(clinic.id).length;
  const gb = Math.round((storageUsed(clinic.id) / 1e9) * 100) / 100;
  const other = clinic.plan === 'core' ? 'retain' : 'core';
  const price = (n) => html`<strong>${rupees(n)}</strong> before GST · <strong>${rupees(withGst(n))}</strong> with 18% GST`;
  return html`<section class="panel stack"><div class="row between"><div><h2>${PLANS[clinic.plan].name}</h2><p class="muted">${PLANS[clinic.plan].summary}</p></div>${clinic.founding ? chip('Founding clinic', 'accent') : ''}</div>
      <p class="price">${price(q.beforeGst)} <span class="muted">per ${clinic.billing_cycle === 'yearly' ? 'year (10 months for 12)' : 'month'}${index ? `, branch ${index + 1} price` : ''}</span></p>
      ${clinic.trial_ends_on ? html`<p class="small">Free trial ends ${showDateYear(`${clinic.trial_ends_on}T06:00:00Z`)}.</p>` : ''}
      ${clinic.founding && index === 0 ? html`<p class="small muted">${FOUNDING_NOTE}</p>` : ''}
      <ul class="ticks">${PLANS[clinic.plan].includes.map((x) => html`<li>${x}</li>`)}</ul>
      <p class="small">Add-ons: <strong>Discover</strong> ${clinic.discover ? chip('On', 'ok') : html`${chip('Off')} <span class="muted">${rupees(DISCOVER.build)} once (${rupees(withGst(DISCOVER.build))} with GST), free upkeep for ${DISCOVER.freeMonths} months, then ${rupees(DISCOVER.monthly)} a month (${rupees(withGst(DISCOVER.monthly))} with GST)</span>`} · <strong>Studio</strong> ${clinic.studio ? chip('On', 'ok') : html`${chip('Off')} <span class="muted">custom price after a short chat</span>`}</p></section>
    <section class="panel stack"><h3>Fair use this month</h3>${meter('WhatsApp messages', usageThisMonth(clinic.id), clinic.message_quota)}${meter('Staff logins', staff, FAIR_USE.staffLogins)}${meter('Dentists', doctors, FAIR_USE.doctors)}${meter('Storage', gb, FAIR_USE.storageGb, ' GB')}${planAllows(clinic, 'receptionist') ? meter('Receptionist replies', chatsThisMonth(clinic.id), FAIR_USE.receptionistChats) : ''}</section>
    <section class="panel stack"><h3>${other === 'retain' ? 'Retain' : 'Core'} for this branch</h3><p>${price(quote({ plan: other, branchIndex: index, founding: !!clinic.founding }).beforeGst)} a month</p><p class="small muted">${PLANS[other].includes.join(', ')}.</p></section>
    ${db.get('SELECT COUNT(*) AS n FROM clinics WHERE org_id = ?', clinic.org_id).n === 1 ? html`<div class="callout info"><strong>Running more than one clinic?</strong> A second branch costs ${rupees(quote({ plan: clinic.plan, branchIndex: 1 }).beforeGst)} a month before GST (${rupees(quote({ plan: clinic.plan, branchIndex: 1 }).total)} with GST), and you compare all branches in one view at no extra cost.</div>` : ''}
    <section class="panel"><h3>Extras, only if you need more</h3><div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Extra</th><th class="right">Before GST</th><th class="right">With GST</th></tr></thead><tbody>${EXTRAS.map(([name, n, per]) => { const f = (v) => (v < 10 ? `₹${v.toFixed(2)}` : rupees(v)); return html`<tr><td>${name}</td><td class="right num nowrap">${f(n)} <span class="muted small">${per}</span></td><td class="right num nowrap">${f(n < 10 ? Math.round(n * 118) / 100 : withGst(n))} <span class="muted small">${per}</span></td></tr>`; })}</tbody></table></div><ul class="small" style="margin-top:12px">${TERMS.map((x) => html`<li>${x}</li>`)}</ul></section>
    <p class="hint">Your Svastha One contact changes the plan. Online payment is not connected yet; invoices are sent directly.</p>`;
}

const ACTIVITY = (clinicId) => db.all(`SELECT a.*, u.name, m.role FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id LEFT JOIN memberships m ON m.user_id = a.actor_id AND m.clinic_id = a.clinic_id WHERE a.clinic_id = ? ORDER BY a.id DESC LIMIT 150`, clinicId);
const who = (l) => (l.name ? `${l.name} (${ROLE_LABEL[l.role] || 'staff'})` : l.actor_type === 'patient' ? 'Patient' : l.actor_type);

router.get('/settings', guard('settings'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const tab = TABS.find((x) => x[0] === req.query.tab)?.[0] || 'profile';
  const hours = D.clinicHours(clinic);
  const body = {
    profile: () => html`<form method="post" action="/app/settings/profile" class="panel stack"><div class="form-grid"><div class="field"><label for="n">Name</label><input id="n" name="name" value="${clinic.name}" required></div><div class="field"><label for="ph">Phone</label><input id="ph" name="phone" value="${clinic.phone || ''}"></div><div class="field"><label for="ci">City</label><input id="ci" name="city" value="${clinic.city || ''}"></div><div class="field"><label for="dl">Default message language</label><select id="dl" name="lang">${Object.entries(LANGS).map(([k, v]) => html`<option value="${k}" ${k === clinic.default_lang ? raw('selected') : ''}>${v}</option>`)}</select></div><div class="field"><label for="reg">Clinic registration no. <span class="opt">optional, shown on bills &amp; prescriptions</span></label><input id="reg" name="reg_number" value="${clinic.reg_number || ''}"></div><div class="field"><label for="gst">GSTIN <span class="opt">optional, only if GST-registered</span></label><input id="gst" name="gst_number" value="${clinic.gst_number || ''}" maxlength="20"></div></div>
      <div class="field"><label for="ad">Address</label><textarea id="ad" name="address" rows="2">${clinic.address || ''}</textarea></div><div><button class="btn primary" type="submit">${t('Save')}</button></div></form>`,
    hours: () => html`<form method="post" action="/app/settings/hours" class="panel stack"><p class="muted small">Online booking and the appointment picker use these. Leave a day blank when closed.</p>
      <div class="tablewrap"><table><thead><tr><th>Day</th><th>Opens</th><th>Closes</th></tr></thead><tbody>${DAYS.map(([d, name]) => html`<tr><td>${name}</td><td><input aria-label="${name} opens" name="open${d}" type="time" value="${hours[d]?.[0] || ''}"></td><td><input aria-label="${name} closes" name="close${d}" type="time" value="${hours[d]?.[1] || ''}"></td></tr>`)}</tbody></table></div>
      <div class="field"><label for="sl">Appointment length (minutes)</label><input id="sl" name="slot" type="number" min="10" max="120" step="5" value="${clinic.slot_minutes}"></div><div><button class="btn primary" type="submit">${t('Save')}</button></div></form>`,
    reminders: () => html`<form method="post" action="/app/settings/reminders" class="panel stack"><div class="form-grid"><div class="field"><label for="rd">Remind before a sitting (days)</label><input id="rd" name="reminderDays" type="number" min="1" max="7" value="${clinic.reminder_days_before}"></div><div class="field"><label for="po">Post-op check-in after (hours)</label><input id="po" name="postop" type="number" min="6" max="96" value="${clinic.postop_hours}"></div><div class="field"><label for="fr">Average recall visit fee (₹)</label><input id="fr" name="feeRecall" type="number" min="0" step="50" value="${clinic.fee_recall}"><div class="hint">Used to estimate recovered revenue.</div></div></div>
      ${planAllows(clinic, 'receptionist') ? html`<label class="check"><input type="checkbox" name="receptionist" value="1" ${clinic.receptionist_on ? raw('checked') : ''}> <span>WhatsApp receptionist answers timings, address, fees and booking questions. Symptoms and anything else go to your team.</span></label>` : html`<p class="small muted">Sitting follow-ups, recalls and post-op check-ins run on the Retain plan.</p>`}<div><button class="btn primary" type="submit">${t('Save')}</button></div></form>`,
    plan: () => html`<div class="stack">${planSummary(clinic)}</div>`,
    activity: () => html`<div class="tablewrap"><table class="cards"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th></tr></thead><tbody>${ACTIVITY(clinic.id).map((l) => html`<tr><td class="small" data-th="When">${showDateTime(l.created_at)}</td><td class="small" data-th="Who">${who(l)}</td><td data-th="Action">${l.action}</td><td class="small mono" data-th="Record">${l.entity ? `${l.entity} ${String(l.entity_id).slice(0, 12)}` : ''}</td></tr>`)}</tbody></table></div>`
  };
  res.send(staffPage(req, {
    title: t('Settings'),
    body: html`${pageHead(t('Settings'))}${settingsSubNav(req)}<nav class="tabs minor" aria-label="Settings sections">${TABS.map(([k, l]) => html`<a href="/app/settings?tab=${k}" ${k === tab ? raw('aria-current="page"') : ''}>${l}</a>`)}</nav>${body[tab]()}`
  }));
});

const saved = (req, res, tab) => { audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'settings.update', meta: { section: tab } }); res.flash('Settings saved.'); res.redirect(`/app/settings?tab=${tab}`); };
router.post('/settings/profile', guard('settings'), (req, res) => {
  const b = req.body, name = text(b.name, 80);
  if (!name) throw new D.UserError('Enter the clinic name.');
  db.run('UPDATE clinics SET name = ?, phone = ?, city = ?, address = ?, default_lang = ?, reg_number = ?, gst_number = ? WHERE id = ?', name, text(b.phone, 20), text(b.city, 60), text(b.address, 300), LANGS[b.lang] ? b.lang : 'en', text(b.reg_number, 40) || null, text(b.gst_number, 20).toUpperCase() || null, req.staff.clinic.id);
  saved(req, res, 'profile');
});
router.post('/settings/hours', guard('settings'), (req, res) => {
  const b = req.body, hours = {};
  for (const [d] of DAYS) { const o = b[`open${d}`], c = b[`close${d}`]; if (o && c) { if (o >= c) throw new D.UserError('Closing time must be after opening time.'); hours[d] = [o, c]; } }
  db.run('UPDATE clinics SET hours_json = ?, slot_minutes = ? WHERE id = ?', JSON.stringify(hours), num(b.slot, 10, 120, 'Appointment length'), req.staff.clinic.id);
  saved(req, res, 'hours');
});
router.post('/settings/reminders', guard('settings'), (req, res) => {
  const b = req.body, c = req.staff.clinic;
  db.run('UPDATE clinics SET reminder_days_before = ?, postop_hours = ?, fee_recall = ?, receptionist_on = ? WHERE id = ?',
    num(b.reminderDays, 1, 7, 'Reminder days'), num(b.postop, 6, 96, 'Post-op hours'), num(b.feeRecall, 0, 100000, 'Recall fee'), planAllows(c, 'receptionist') ? (b.receptionist ? 1 : 0) : c.receptionist_on, c.id);
  saved(req, res, 'reminders');
});

/* ================= team ================= */
const rolesAddable = (req) => (req.staff.role === 'admin' ? ROLE_ORDER : ROLE_ORDER.filter((r) => r !== 'admin'));
/** An owner's dentist profile is verified by the admin; dentists' credentials by owner or admin, never self. */
const mayEditCredentials = (req, m) => (m.role === 'owner' ? req.staff.role === 'admin' : m.role === 'dentist' && m.user_id !== req.staff.user.id);
const mayManage = (req, m) => m.role !== 'admin' || req.staff.role === 'admin';
/** A password reset hands over the whole account, so it is limited to people entirely within your clinics. */
function mayReset(req, m) {
  if (m.user_id === req.staff.user.id || !mayManage(req, m)) return false;
  if (req.staff.role !== 'admin' && m.role === 'owner') return false;
  const mine = new Set(req.staff.memberships.filter((x) => x.role === req.staff.role).map((x) => x.clinic_id));
  return db.all('SELECT clinic_id, role FROM memberships WHERE user_id = ?', m.user_id).every((x) => mine.has(x.clinic_id) && (req.staff.role === 'admin' || !['admin', 'owner'].includes(x.role)));
}
export const credentialGaps = (members) => members.filter((m) => m.active && isClinician(m) && (!m.qualification || !m.council_reg));

router.get('/team', guard('settings'), (req, res) => {
  const { clinic } = req.staff; const t = req.t;
  const members = db.all(`SELECT m.*, u.name, u.email, u.phone FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.clinic_id = ? ORDER BY CASE m.role WHEN 'admin' THEN 0 WHEN 'owner' THEN 1 WHEN 'dentist' THEN 2 WHEN 'front_desk' THEN 3 ELSE 4 END, u.name`, clinic.id);
  const gaps = credentialGaps(members);
  const approve = (m) => (canApprove(m) ? chip('Yes', 'ok') : isClinician(m) ? chip('Needs qualification', 'warn') : html`<span class="muted">No</span>`);
  res.send(staffPage(req, {
    title: t('Team'),
    body: html`${pageHead(t('Team'), 'Dentist names, qualifications and State Dental Council numbers appear on your public website. Roles control what each person can open.')}${settingsSubNav(req)}
      ${gaps.length ? html`<div class="callout" style="margin-bottom:16px"><strong>Credential check.</strong> Missing qualification or council number: ${gaps.map((m) => m.name).join(', ')}.</div>` : ''}
      <div class="tablewrap"><table class="cards"><thead><tr><th>Name</th><th>Role</th><th>Can approve content?</th><th>Status</th></tr></thead><tbody>${members.map((m) => html`<tr><td data-th="Name"><a class="name" href="#m-${m.user_id}">${m.name}</a><div class="small muted">${m.email}</div></td><td data-th="Role">${roleChip(m, t)}</td><td data-th="Approves">${approve(m)}</td><td data-th="Status">${m.active ? chip('Active', 'ok') : chip('Inactive', 'alert')}</td></tr>`)}</tbody></table></div>
      <section class="section"><header><h2>Manage</h2></header><div class="stack">${members.filter((m) => mayManage(req, m)).map((m) => html`<details class="panel" id="m-${m.user_id}" ${gaps.includes(m) ? raw('open') : ''}><summary>${m.name} ${roleChip(m, t)}</summary>
        <form method="post" action="/app/team/${m.user_id}" class="stack" style="margin-top:12px">
          ${m.role === 'owner' ? (req.staff.role === 'admin' ? html`<label class="check"><input type="checkbox" name="is_dentist" value="1" ${m.is_dentist ? raw('checked') : ''}> <span>Also a practising dentist</span></label>` : html`<p class="small muted">${m.is_dentist ? 'Practising dentist.' : 'Not set up as a dentist.'} The admin verifies and changes an owner's dentist profile.</p>`) : ''}
          ${['dentist', 'owner'].includes(m.role) ? (mayEditCredentials(req, m) ? html`<div class="form-grid"><div class="field"><label for="q${m.user_id}">Qualification</label><input id="q${m.user_id}" name="qualification" value="${m.qualification || ''}" placeholder="BDS, MDS (Endodontics)"></div><div class="field"><label for="r${m.user_id}">State Dental Council registration no.</label><input id="r${m.user_id}" name="council_reg" value="${m.council_reg || ''}" placeholder="TN-12345"></div></div>` : m.qualification ? html`<p class="small">${m.qualification} · <span class="mono">${m.council_reg || 'no registration number'}</span></p>` : '') : ''}
          <div class="row">${mayEditCredentials(req, m) ? html`<button class="btn sm" type="submit" name="op" value="save">Save</button>` : ''}${m.user_id !== req.staff.user.id ? html`<button class="btn sm quiet" type="submit" name="op" value="${m.active ? 'deactivate' : 'activate'}">${m.active ? 'Deactivate' : 'Reactivate'}</button>` : ''}</div></form>
        ${mayReset(req, m) ? html`<form method="post" action="/app/team/${m.user_id}/password" class="row" style="margin-top:12px;align-items:flex-end"><div class="field"><label for="pw${m.user_id}">New temporary password</label><input id="pw${m.user_id}" name="password" minlength="8" required autocomplete="off"></div><button class="btn sm quiet" type="submit">Reset password</button></form>` : ''}</details>`)}</div></section>
      <section class="section"><header><h2>Add a team member</h2></header>
        <form method="post" action="/app/team" class="panel stack"><dl class="kv wide">${rolesAddable(req).map((r) => html`<dt>${ROLE_LABEL[r]}</dt><dd>${ROLE_HELP[r]}</dd>`)}</dl>
          <div class="form-grid"><div class="field"><label for="tn">Name</label><input id="tn" name="name" required></div><div class="field"><label for="te">Email</label><input id="te" name="email" type="email" required></div>
          <div class="field"><label for="tr">Role</label><select id="tr" name="role">${rolesAddable(req).slice().reverse().map((r) => html`<option value="${r}" ${r === 'front_desk' ? raw('selected') : ''}>${ROLE_LABEL[r]}</option>`)}</select></div>
          <div class="field"><label for="tp">Temporary password</label><input id="tp" name="password" type="text" minlength="8" autocomplete="off"><div class="hint">Share it privately. If this email already has an account, leave it blank and they keep their password.</div></div></div>
          <div><button class="btn primary" type="submit">Add to ${clinic.name}</button></div></form></section>`
  }));
});
router.post('/team', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const email = String(req.body.email || '').trim().toLowerCase();
  const role = req.body.role;
  if (!rolesAddable(req).includes(role)) throw new D.UserError('You cannot add that role.', 403);
  db.tx(() => {
    const u = db.get('SELECT id FROM users WHERE email = ?', email);
    let uid = u?.id;
    if (!uid) { uid = createUser({ name: text(req.body.name, 80), email, password: req.body.password }); db.run('UPDATE users SET must_change_password = 1 WHERE id = ?', uid); }
    if (db.get('SELECT 1 FROM memberships WHERE user_id = ? AND clinic_id = ?', uid, clinic.id)) throw new D.UserError('That person is already on this clinic\'s team.');
    addMembership(uid, clinic.id, role);
    audit({ clinicId: clinic.id, ...actor(req), action: 'team.add', entity: 'user', entityId: uid, meta: { role } });
  });
  res.flash('Team member added.'); res.redirect('/app/team');
});
const member = (req) => {
  const m = db.get('SELECT * FROM memberships WHERE user_id = ? AND clinic_id = ?', req.params.uid, req.staff.clinic.id);
  if (!m) throw new D.UserError('Team member not found.', 404);
  if (!mayManage(req, m)) throw new D.UserError('Only an admin can change an admin account.', 403);
  return m;
};
router.post('/team/:uid', guard('settings'), (req, res) => {
  const { clinic } = req.staff;
  const m = member(req);
  if (req.body.op === 'deactivate' || req.body.op === 'activate') {
    if (m.user_id === req.staff.user.id) throw new D.UserError('You cannot deactivate yourself.');
    db.run('UPDATE memberships SET active = ? WHERE user_id = ? AND clinic_id = ?', req.body.op === 'activate' ? 1 : 0, m.user_id, clinic.id);
    if (req.body.op === 'deactivate') db.run('DELETE FROM sessions WHERE user_id = ?', m.user_id);
  } else {
    if (!mayEditCredentials(req, m)) throw new D.UserError('You cannot change these credentials.', 403);
    db.run('UPDATE memberships SET qualification = ?, council_reg = ?, is_dentist = ? WHERE user_id = ? AND clinic_id = ?', text(req.body.qualification, 80) || null, text(req.body.council_reg, 40) || null,
      m.role === 'owner' ? (req.body.is_dentist ? 1 : 0) : 0, m.user_id, clinic.id);
  }
  audit({ clinicId: clinic.id, ...actor(req), action: 'team.update', entity: 'user', entityId: m.user_id, meta: { op: req.body.op } });
  res.flash('Saved.'); res.redirect('/app/team');
});
router.post('/team/:uid/password', guard('settings'), (req, res) => {
  const m = member(req);
  if (!mayReset(req, m)) throw new D.UserError('You cannot reset this person\'s password.', 403);
  if (String(req.body.password || '').length < 8) throw new D.UserError('Use at least 8 characters.');
  db.run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', hashPassword(req.body.password), m.user_id);
  db.run('DELETE FROM sessions WHERE user_id = ?', m.user_id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'team.password_reset', entity: 'user', entityId: m.user_id });
  res.flash('Password reset. Share the temporary password privately.'); res.redirect('/app/team');
});

/* ================= my settings (every role) ================= */
const PREFS = {
  admin: [], owner: [['monthlyEmail', 'Email me a summary on the 1st of each month'], ['dailyWhatsApp', 'Send me a WhatsApp summary each morning']],
  dentist: [], front_desk: [['confirmSend', 'Ask before sending a manual WhatsApp message'], ['sound', 'Play a sound on the queue screen when someone new is waiting']],
  lab: [['urgentSound', 'Play a sound on the lab queue when an urgent order arrives']]
};

router.get('/my-settings', (req, res) => {
  const { user, role, membership, prefs, clinic } = req.staff; const t = req.t;
  const clinician = isClinician(membership);
  res.send(staffPage(req, {
    title: t('My settings'),
    body: html`${pageHead(t('My settings'), 'These belong to you, not the clinic.')}
      <div class="two-col">
      <div class="stack"><form method="post" action="/app/my-settings" class="panel stack"><h2>${t('Profile and preferences')}</h2>
        <div class="field"><label for="mn">${t('Display name')}</label><input id="mn" name="name" value="${user.name}" required maxlength="80"></div>
        ${tamilAvailable() ? html`<div class="field"><label for="ml">${t('Language')}</label><select id="ml" name="ui_lang">${Object.entries(UI_LANGS).map(([k, v]) => html`<option value="${k}" ${k === req.lang ? raw('selected') : ''}>${v}</option>`)}</select><div class="hint">Screen language only. Patient messages keep each patient's language.</div></div>` : ''}
        ${role === 'owner' ? html`<div class="field"><label for="mp">My mobile for summaries</label><input id="mp" name="phone" inputmode="tel" value="${user.phone || ''}"></div>` : ''}
        ${role === 'front_desk' ? html`<div class="field"><label for="qv">Queue view</label><select id="qv" name="queueView"><option value="board">${t('Board')}</option><option value="list" ${prefs.queueView === 'list' ? raw('selected') : ''}>${t('List')}</option></select></div>` : ''}
        ${PREFS[role].map(([k, label]) => html`<label class="check"><input type="checkbox" name="${k}" value="1" ${prefs[k] ? raw('checked') : ''}> <span>${label}</span></label>`)}
        ${role === 'lab' ? html`<div class="field"><label for="lfo">Lab report footer or bench label</label><input id="lfo" name="labFooter" value="${prefs.labFooter || ''}" maxlength="120" placeholder="In-house lab, bench 1"></div>` : ''}
        ${clinician ? html`<div class="field"><label for="sig">Prescription signature line</label><input id="sig" name="signature_line" value="${membership.signature_line || ''}" maxlength="200" placeholder="${[user.name, membership.qualification, membership.council_reg && `Reg. No. ${membership.council_reg}`].filter(Boolean).join(', ')}"></div><div class="field"><label for="pon">Default post-op instructions</label><textarea id="pon" name="postop_note" rows="4" maxlength="2000">${membership.postop_note || ''}</textarea><div class="hint">Pre-fills new prescriptions and notes.</div></div>` : ''}
        <div><button class="btn primary" type="submit">${t('Save')}</button></div></form></div>
      <div class="stack">
        ${clinician || role === 'dentist' ? html`<section class="panel"><h2>My credentials</h2><dl class="kv" style="margin-top:10px"><dt>Qualification</dt><dd>${membership.qualification || html`<span class="muted">Not recorded</span>`}</dd><dt>Council registration</dt><dd class="mono">${membership.council_reg || 'Not recorded'}</dd></dl><p class="hint">${role === 'owner' ? 'The admin verifies changes.' : 'The clinic owner or admin changes these.'}</p></section>` : ''}
        ${role === 'owner' ? html`<section class="panel"><h2>Plan</h2><p style="margin-top:8px">${PLANS[clinic.plan].name} · <a href="/app/settings?tab=plan">See plan and billing</a></p></section>` : ''}
        ${role === 'admin' ? html`<section class="panel"><h2>Audit</h2><p style="margin-top:8px"><a href="/app/setup/deletions">Deletion log</a> · <a href="/app/settings?tab=activity">Activity log</a></p></section>` : ''}
        <form method="post" action="/app/my-settings/password" class="panel stack"><h2>${t('Change password')}</h2><div class="field"><label for="cur">${t('Current password')}</label><input id="cur" name="current" type="password" required autocomplete="current-password"></div><div class="field"><label for="np">${t('New password')}</label><input id="np" name="password" type="password" minlength="8" required autocomplete="new-password"></div><div class="field"><label for="np2">${t('Repeat new password')}</label><input id="np2" name="confirm" type="password" minlength="8" required autocomplete="new-password"></div><div><button class="btn" type="submit">${t('Change password')}</button></div></form>
        ${['admin', 'owner'].includes(role) ? html`<form method="post" action="/app/my-settings/email" class="panel stack"><h2>${t('Change email')}</h2><div class="field"><label for="em">${t('New email')}</label><input id="em" name="email" type="email" value="${user.email}" required></div><div class="field"><label for="emp">${t('Current password')}</label><input id="emp" name="current" type="password" required autocomplete="current-password"></div><div><button class="btn" type="submit">${t('Change email')}</button></div></form>` : ''}
      </div></div>`
  }));
});

router.post('/my-settings', (req, res) => {
  const { user, role, membership, prefs } = req.staff; const b = req.body;
  const name = text(b.name, 80);
  if (name.length < 2) throw new D.UserError('Enter your name.');
  const next = { ...prefs };
  for (const [k] of PREFS[role]) next[k] = !!b[k];
  if (role === 'front_desk') next.queueView = b.queueView === 'list' ? 'list' : 'board';
  if (role === 'lab') next.labFooter = text(b.labFooter, 120);
  let phone = user.phone;
  if (role === 'owner') {
    phone = text(b.phone, 20) ? normalizePhone(b.phone) : null;
    if (text(b.phone, 20) && !phone) throw new D.UserError('Enter a valid mobile number.');
    if (next.dailyWhatsApp && !phone) throw new D.UserError('Add your mobile number to get the WhatsApp summary.');
  }
  const lang = b.ui_lang === 'ta' ? 'ta' : b.ui_lang === 'en' ? 'en' : user.ui_lang;
  db.run('UPDATE users SET name = ?, phone = ?, ui_lang = ?, prefs_json = ? WHERE id = ?', name, phone, lang, JSON.stringify(next), user.id);
  if (lang) res.cookie('sv_ui_lang', lang, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  if (isClinician(membership)) db.run('UPDATE memberships SET signature_line = ?, postop_note = ? WHERE user_id = ? AND clinic_id = ?', text(b.signature_line, 200) || null, text(b.postop_note, 2000) || null, user.id, membership.clinic_id);
  audit({ clinicId: membership.clinic_id, ...actor(req), action: 'profile.update' });
  res.flash('Saved.'); res.redirect('/app/my-settings');
});
const checkPassword = (req) => {
  if (!verifyPassword(String(req.body.current || ''), db.get('SELECT password_hash FROM users WHERE id = ?', req.staff.user.id).password_hash)) throw new D.UserError('Your current password is not right.');
};
router.post('/my-settings/password', (req, res) => {
  checkPassword(req);
  if (String(req.body.password || '').length < 8) throw new D.UserError('Use at least 8 characters.');
  if (req.body.password !== req.body.confirm) throw new D.UserError('The two new passwords do not match.');
  db.run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', hashPassword(req.body.password), req.staff.user.id);
  db.run('DELETE FROM sessions WHERE user_id = ? AND id != ?', req.staff.user.id, req.staff.session.id); // sign out other devices
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'profile.password' });
  res.flash('Password changed. Other devices were signed out.'); res.redirect('/app/my-settings');
});
router.post('/my-settings/email', (req, res) => {
  if (!['admin', 'owner'].includes(req.staff.role)) throw new D.UserError('Ask your clinic owner or admin to change your email.', 403);
  checkPassword(req);
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new D.UserError('Enter a valid email address.');
  if (db.get('SELECT 1 FROM users WHERE email = ? AND id != ?', email, req.staff.user.id)) throw new D.UserError('That email is already registered.');
  db.run('UPDATE users SET email = ? WHERE id = ?', email, req.staff.user.id);
  audit({ clinicId: req.staff.clinic.id, ...actor(req), action: 'profile.email' });
  res.flash('Email changed. Use it next time you sign in.'); res.redirect('/app/my-settings');
});
