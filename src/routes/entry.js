/** The front door: greeting (/), first-time onboarding, screen language, clinic logo. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { authPage, greetingPage, clinicLogo, langToggle, icon, ACCENTS } from '../views/layout.js';
import { createSession, cookieOpts, rateLimit, safeEqual, STAFF_COOKIE } from '../lib/auth.js';
import { createUser, createClinic, addMembership, DEFAULT_HOURS } from '../bootstrap.js';
import { ROLE_HELP, homeFor } from '../lib/roles.js';
import { PLANS, DISCOVER, monthlyPrice, withGst, FOUNDING_NOTE } from '../lib/pricing.js';
import { LANGS } from '../lib/templates.js';
import { fromDataUrl, saveFile, readFile, fileExists } from '../lib/files.js';
import { normalizePhone } from '../lib/phone.js';
import { addDaysDate, localDate, nowIso } from '../lib/dates.js';
import { audit } from '../lib/audit.js';
import { loadStarterData } from '../services/demo.js';
import { rupees } from '../views/layout.js';
import { Router, back, num, text } from './util.js';

export const router = Router();
export const isFresh = () => !db.get('SELECT 1 FROM clinics LIMIT 1');
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];

/* ---------- greeting ---------- */
const greetingClinic = (req) => {
  const remembered = req.cookies.sv_clinic && D.getClinic(req.cookies.sv_clinic);
  if (remembered) return remembered;
  const two = db.all('SELECT * FROM clinics LIMIT 2');
  return two.length === 1 ? two[0] : null;
};
const hello = () => { const h = new Date(Date.now() + 330 * 60e3).getUTCHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const todayLabel = () => new Date(Date.now() + 330 * 60e3).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const monogram = (name) => String(name || 'Svastha').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const readLastUser = (req) => { try { return req.cookies.sv_last_user ? JSON.parse(req.cookies.sv_last_user) : null; } catch { return null; } };

const brandMark = raw('<span class="greet-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="2" y="2" width="20" height="20" rx="6" fill="currentColor"/><path d="M10.25 6.5h3.5v3.75H17.5v3.5h-3.75v3.75h-3.5v-3.75H6.5v-3.5h3.75V6.5z" fill="#fff"/></svg></span>');

router.get('/', (req, res) => {
  if (req.staff) return res.redirect(homeFor(req.staff.role));
  const t = req.t;
  const fresh = isFresh();
  const c = fresh ? null : greetingClinic(req);
  const rawLast = fresh ? null : readLastUser(req);
  const last = rawLast && (!c || rawLast.clinicId === c.id) ? rawLast : null;
  const greetTitle = fresh
    ? t('Welcome to Svastha One')
    : last
      ? `${t(hello())}, ${last.name}`
      : `${t(hello())}, ${c ? c.name : 'Svastha One'}`;

  let hoursText = t('By appointment');
  let hasLab = false;
  if (c) {
    const day = new Date(Date.now() + 330 * 60e3).getUTCDay();
    const h = D.clinicHours(c)[day];
    hoursText = h ? `${h[0]} – ${h[1]}` : t('Closed today');
    hasLab = !!db.get("SELECT 1 FROM memberships WHERE clinic_id = ? AND role = 'lab' AND active = 1 LIMIT 1", c.id);
  }

  const topbar = html`<header class="greet-topbar">
    <div class="greet-brand-wrap">
      <a class="brand" href="/">${brandMark}<span>Svastha One</span></a>
      ${c?.city ? html`<span class="greet-city">${c.city}</span>` : fresh ? html`<span class="greet-city">${t('First-time setup')}</span>` : html`<span class="greet-city">${t('Dental Practice OS')}</span>`}
    </div>
    <div class="greet-top-actions">
      ${langToggle(req.lang, '/')}
      <a class="btn sm quiet" href="/login">${t('Sign in')}</a>
    </div>
  </header>`;

  const trustStrip = html`<ul class="greet-trust" aria-label="Workspace highlights">
    <li>${icon('tooth')}<span>${t('3D FDI charting')}</span></li>
    <li>${icon('shield')}<span>${t('Role-scoped access')}</span></li>
    <li>${icon('check')}<span>${t('Audit-logged records')}</span></li>
  </ul>`;

  const leftHero = fresh
    ? html`<div class="greet-hero">
        <span class="greet-pill"><span class="pip-ok" aria-hidden="true"></span>${t('Ready for setup')}</span>
        <div class="greet-identity">
          <div class="greet-monogram" aria-hidden="true">S1</div>
          <div>
            <p class="greet-hello">${t('Dental Practice OS')}</p>
            <h1>${t('Welcome to Svastha One')}</h1>
          </div>
        </div>
        <p class="lede">${t('Calm, role-aware clinical operations for modern dental practices — set up your clinic in five guided steps.')}</p>
        <div class="greet-actions">
          <a class="btn primary big" href="/onboarding" autofocus>${t('Start Clinic Setup')} →</a>
          <a class="btn quiet big" href="/login">${t('Already set up? Sign in')}</a>
        </div>
        ${trustStrip}
      </div>`
    : html`<div class="greet-hero">
        <span class="greet-pill"><span class="pip-ok" aria-hidden="true"></span>${t('Clinic workspace ready')} · ${todayLabel()}</span>
        <div class="greet-identity">
          ${c?.logo_path ? clinicLogo(c, 'greet-logo') : html`<div class="greet-monogram" aria-hidden="true">${monogram(c?.name || 'Svastha One')}</div>`}
          <div>
            <p class="greet-hello">${t(hello())}${last && c ? ` · ${c.name}` : !c && !last ? ' · Svastha One' : ''}</p>
            <h1>${last ? last.name : (c ? c.name : t('Calm operations for modern dental clinics.'))}</h1>
          </div>
        </div>
        ${last
          ? html`<p class="lede">Pick up where you left off in <strong>${c ? c.name : 'your clinic'}</strong>.</p>`
          : c?.tagline
            ? html`<p class="lede">${c.tagline}</p>`
            : c
              ? html`<p class="lede">${t('Sign in to your account to open your workspace.')}</p>`
              : html`<p class="lede">${t('Appointments, 3D tooth charting, prescriptions, lab orders, and consent — unified in one privacy-first workspace.')}</p>`}
        <div class="greet-actions">
          ${last
            ? html`<a class="btn primary big" href="/login?email=${encodeURIComponent(last.email)}" autofocus>${t('Continue')} (${last.name}) →</a>
                <a class="btn quiet big" href="/login?switch=1">${t('Sign in as someone else')}</a>
                <form method="post" action="/forget-user" class="inline-form"><button class="btn sm quiet" type="submit">${t('Not you?')}</button></form>`
            : html`<a class="btn primary big" href="/login" autofocus>${t('Sign in to Clinic')} →</a>`}
        </div>
        ${trustStrip}
      </div>`;

  const rightCard = fresh
    ? html`<aside class="greet-card" aria-label="Setup overview">
        <div class="greet-card-head">
          <span class="label">5-Step Clinic Setup</span>
          <span class="greet-badge">Guided onboarding</span>
        </div>
        <ol class="greet-setup-list">
          <li><strong>Clinic identity &amp; branding</strong><span>Name, city, logo and accent colour</span></li>
          <li><strong>Plan &amp; add-ons</strong><span>Core or Retain, Discover, Studio</span></li>
          <li><strong>Admin &amp; owner accounts</strong><span>Separate admin + dentist-owner option</span></li>
          <li><strong>Staff &amp; permissions</strong><span>Dentists, receptionists and lab</span></li>
          <li><strong>Hours &amp; reminders</strong><span>Slots, follow-ups and go-live</span></li>
        </ol>
        <div class="greet-card-foot">
          <span class="small muted">Svastha One · ${t('Dental Practice OS')}</span>
          <a class="btn sm primary" href="/onboarding">${t('Start Clinic Setup')} →</a>
        </div>
      </aside>`
    : c
      ? html`<aside class="greet-card" aria-label="Clinic information">
          <div class="greet-card-head">
            <span class="label">${c.name}</span>
            <span class="greet-badge ok">${todayLabel()}</span>
          </div>
          <dl class="greet-info-list">
            <div><dt>${t('Location')}</dt><dd>${c.city || t('Clinic workspace')}</dd></div>
            <div><dt>${t("Today's hours")}</dt><dd>${hoursText}</dd></div>
            <div><dt>${t('In-house lab')}</dt><dd>${hasLab ? t('Active') : t('Not configured')}</dd></div>
          </dl>
          <div class="greet-modules" aria-label="Included modules">
            <span>${icon('calendar')} ${t('Schedule & Queue')}</span>
            <span>${icon('tooth')} ${t('3D Chart & Rx')}</span>
            <span>${icon('flask')} ${t('Lab & Consent')}</span>
          </div>
          <div class="greet-card-foot">
            <span class="small muted">${t('Clinic staff workspace')}</span>
            <a class="btn sm primary" href="/login">${t('Sign in')} →</a>
          </div>
        </aside>`
      : html`<aside class="greet-card" aria-label="Workspace access">
          <div class="greet-card-head">
            <span class="label">${t('Clinic workspace')}</span>
            <span class="greet-badge ok">${todayLabel()}</span>
          </div>
          <ul class="greet-pillar-list">
            <li>
              <span class="greet-pillar-ico">${icon('calendar')}</span>
              <div><strong>${t('Front Desk & Recall')}</strong><span>${t('Live patient queue, sitting reminders, and follow-up calls')}</span></div>
            </li>
            <li>
              <span class="greet-pillar-ico">${icon('tooth')}</span>
              <div><strong>${t('Chairside 3D & Rx')}</strong><span>${t('Interactive 3D FDI tooth chart and structured PDF prescriptions')}</span></div>
            </li>
            <li>
              <span class="greet-pillar-ico">${icon('shield')}</span>
              <div><strong>${t('Lab & Digital Consent')}</strong><span>${t('In-house lab order tracking, e-consent, and encrypted records')}</span></div>
            </li>
          </ul>
          <div class="greet-card-foot">
            <span class="small muted">${t('Authorized clinic staff only')}</span>
            <a class="btn sm primary" href="/login">${t('Sign in')} →</a>
          </div>
        </aside>`;

  const foot = html`<footer class="greet-foot">
    <span>Svastha One · ${t('Dental Practice Operations')}</span>
    <span class="greet-foot-links"><a href="/privacy">${t('Privacy')}</a><a href="/terms">${t('Terms')}</a><a href="/login">${t('Staff sign in')}</a></span>
  </footer>`;

  res.send(greetingPage({
    title: c ? c.name : 'Welcome to Svastha One',
    lang: req.lang,
    clinic: c,
    body: html`<div class="greet-shell" data-entry-greet data-greet-title="${greetTitle}" data-greet-clinic="${c ? c.name : 'Svastha One'}" data-greet-fresh="${fresh ? '1' : '0'}">
      ${topbar}
      <main id="main" class="greet-main">${leftHero}${rightCard}</main>
      ${foot}
    </div>`
  }));
});

router.post('/lang', (req, res) => {
  const lang = req.body.lang === 'ta' ? 'ta' : 'en';
  res.cookie('sv_ui_lang', lang, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 86400e3 });
  if (req.staff) db.run('UPDATE users SET ui_lang = ? WHERE id = ?', lang, req.staff.user.id);
  const to = String(req.body.back || '');
  res.redirect(/^\/(?![/\\])/.test(to) ? to : back(req, '/'));
});

router.get('/logo/:id', (req, res) => {
  const c = D.getClinic(req.params.id);
  if (!c?.logo_path || !fileExists(c.logo_path)) return res.sendStatus(404);
  res.set({ 'Content-Type': c.logo_mime, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }).end(readFile(c.logo_path));
});

router.get('/staff.webmanifest', (_req, res) => {
  res.type('application/manifest+json').json({ name: 'Svastha One Clinic', short_name: 'Svastha', start_url: '/app', scope: '/', display: 'standalone', background_color: '#EBF0F1', theme_color: '#1C46C8',
    icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
});

/* ---------- first-time onboarding (locks itself once a clinic exists) ---------- */
const locked = (req, _res, next) => {
  if (!isFresh()) return next(new D.UserError('Setup is already complete. The clinic admin makes further changes inside the app.', 403));
  if (config.isProd && !config.setupToken) return next(new D.UserError('Set SETUP_TOKEN on the server before running first-time setup.', 403));
  next();
};
const field = (name, label, attrs = '', hint = '') => html`<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" ${raw(attrs)}>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;
const priceLine = (n) => `${rupees(n)} a month before GST (${rupees(withGst(n))} with 18% GST)`;

router.get('/onboarding', locked, (req, res) => {
  const staffRow = (i) => html`<fieldset class="staff-row"><legend class="label">Staff member ${i + 1}</legend><div class="form-grid">
    <div class="field"><label for="sr${i}">Role</label><select id="sr${i}" name="staff_role"><option value="dentist">Dentist</option><option value="front_desk" ${i === 1 ? raw('selected') : ''}>Receptionist</option><option value="lab" ${i === 2 ? raw('selected') : ''}>Lab assistant (in-house lab)</option></select></div>
    <div class="field"><label for="sn${i}">Name</label><input id="sn${i}" name="staff_name" autocomplete="off"></div>
    <div class="field"><label for="se${i}">Email</label><input id="se${i}" name="staff_email" type="email" autocomplete="off"></div>
    <div class="field"><label for="sp${i}">Temporary password</label><input id="sp${i}" name="staff_password" type="text" minlength="8" autocomplete="off"></div>
    <div class="field"><label for="sq${i}">Qualification <span class="opt">dentists</span></label><input id="sq${i}" name="staff_qualification" placeholder="BDS"></div>
    <div class="field"><label for="sg${i}">Council registration no. <span class="opt">dentists</span></label><input id="sg${i}" name="staff_reg" placeholder="TN-12345"></div></div></fieldset>`;
  res.send(authPage({
    title: 'Clinic setup', wide: true,
    body: html`<div class="panel stack wizard"><h1>Clinic setup</h1>${req.flash ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : ''}
      <form method="post" action="/onboarding" data-wizard>
      <ol class="wizard-nav" aria-label="Steps"><li>Clinic</li><li>Plan</li><li>Accounts</li><li>Staff</li><li>Hours</li></ol>
      ${config.setupToken ? html`<div class="field"><label for="setupToken">Setup token</label><input id="setupToken" name="setupToken" type="password" required autocomplete="off"><div class="hint">From the server's SETUP_TOKEN setting.</div></div>` : ''}

      <section data-step class="stack"><h2>1. Clinic identity and branding</h2><div class="form-grid">
        ${field('clinic', 'Clinic name', 'required maxlength="80"')}${field('city', 'City', 'required')}${field('phone', 'Clinic mobile number', 'required inputmode="tel"')}
        <div class="field"><label for="lang">Default message language</label><select id="lang" name="lang">${Object.entries(LANGS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
        <div class="field"><label for="accent">Brand accent colour</label><select id="accent" name="accent">${Object.entries(ACCENTS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div></div>
        <div class="field"><label for="address">Address</label><textarea id="address" name="address" rows="2" required></textarea></div>
        <div class="field"><label for="logofile">Logo <span class="opt">PNG or JPG under 400 KB, optional</span></label><input id="logofile" type="file" accept="image/png,image/jpeg" data-dataurl="#logo" data-max="400000"><input type="hidden" id="logo" name="logo"></div></section>

      <section data-step class="stack"><h2>2. Plan and add-ons</h2>
        ${Object.entries(PLANS).map(([k, p]) => html`<label class="choice"><input type="radio" name="plan" value="${k}" ${k === 'retain' ? raw('checked') : ''}><span><strong>${p.name}</strong> · ${priceLine(monthlyPrice(k))}<br><span class="muted small">${p.summary} ${p.includes.join(', ')}.</span></span></label>`)}
        <label class="check"><input type="checkbox" name="founding" value="1"> <span>Founding clinic price. <span class="muted">${FOUNDING_NOTE}</span></span></label>
        <label class="check"><input type="checkbox" name="discover" value="1"> <span>Add <strong>Discover</strong> (website and Google profile): ${rupees(DISCOVER.build)} once before GST (${rupees(withGst(DISCOVER.build))} with GST). Upkeep is free for ${DISCOVER.freeMonths} months, then ${rupees(DISCOVER.monthly)} a month before GST.</span></label>
        <label class="check"><input type="checkbox" name="studio" value="1"> <span>Add <strong>Studio</strong> (social content): custom price after a short chat, minimum 3 months.</span></label>
        <p class="hint">More than one branch? Set up the first here. The admin adds the others afterwards at the branch price, with one owner dashboard at no extra cost.</p></section>

      <section data-step class="stack"><h2>3. Admin and owner accounts</h2>
        <div class="callout info"><strong>Admin.</strong> ${ROLE_HELP.admin}</div>
        <div class="form-grid">${field('admin_name', 'Admin name', 'required')}${field('admin_email', 'Admin email', 'type="email" required')}${field('admin_password', 'Admin password', 'type="password" minlength="8" required autocomplete="new-password"')}</div>
        <div class="callout info"><strong>Owner.</strong> ${ROLE_HELP.owner}</div>
        <div class="form-grid">${field('owner_name', 'Owner full name', 'required')}${field('owner_email', 'Owner email', 'type="email" required')}${field('owner_password', 'Owner temporary password', 'type="text" minlength="8" required autocomplete="off"')}</div>
        <label class="check"><input type="checkbox" name="owner_is_dentist" value="1" data-toggle="#owner-dentist"> <span>The owner is also a practising dentist</span></label>
        <div class="form-grid" id="owner-dentist">${field('owner_qualification', 'Qualification', 'placeholder="BDS, MDS"')}${field('owner_reg', 'State Dental Council registration no.', 'placeholder="TN-12345"')}</div></section>

      <section data-step class="stack"><h2>4. Staff and permissions</h2>
        <dl class="kv wide"><dt>Dentist</dt><dd>${ROLE_HELP.dentist}</dd><dt>Receptionist</dt><dd>${ROLE_HELP.front_desk}</dd><dt>Lab</dt><dd>${ROLE_HELP.lab}</dd></dl>
        <p class="callout"><strong>Only the admin can delete records.</strong> Leave a block empty to skip it. More people can be added later in Team.</p>
        ${[0, 1, 2, 3, 4].map(staffRow)}</section>

      <section data-step class="stack"><h2>5. Hours, reminders and finish</h2>
        <div class="tablewrap"><table><thead><tr><th>Day</th><th>Opens</th><th>Closes</th></tr></thead><tbody>${DAYS.map(([d, name]) => html`<tr><td>${name}</td><td><input aria-label="${name} opens" name="open${d}" type="time" value="${DEFAULT_HOURS[d]?.[0] || ''}"></td><td><input aria-label="${name} closes" name="close${d}" type="time" value="${DEFAULT_HOURS[d]?.[1] || ''}"></td></tr>`)}</tbody></table></div>
        <div class="form-grid">${field('slot', 'Appointment length (minutes)', 'type="number" min="10" max="120" step="5" value="30"')}${field('reminderDays', 'Remind before a sitting (days)', 'type="number" min="1" max="7" value="2"')}${field('postop', 'Post-op check-in after (hours)', 'type="number" min="6" max="96" value="24"')}${field('feeRecall', 'Average recall visit fee (₹)', 'type="number" min="0" step="50" value="800"')}</div>
        <label class="check"><input type="checkbox" name="demo" value="1"> <span>Load sample patients for staff training</span></label>
        <label class="check"><input type="checkbox" name="terms" value="1" required> <span>The clinic agrees to the <a href="/terms" target="_blank">terms</a> and <a href="/privacy" target="_blank">privacy notice</a>.</span></label>
        <button class="btn primary" type="submit">Finish and launch</button></section>
      </form></div>`
  }));
});

router.post('/onboarding', locked, (req, res) => {
  if (!rateLimit(`onboard:${req.ip}`, 20, 3600e3)) throw new D.UserError('Too many attempts. Wait a while.', 429);
  const b = req.body;
  if (config.setupToken && !safeEqual(String(b.setupToken || ''), config.setupToken)) throw new D.UserError('The setup token is not right.', 403);
  if (!b.terms) throw new D.UserError('Accept the terms to continue.');
  const name = text(b.clinic, 80), phone = normalizePhone(b.phone);
  if (!name) throw new D.UserError('Enter the clinic name.');
  if (!phone) throw new D.UserError('Enter a valid clinic mobile number.');
  if (!text(b.admin_name) || !text(b.owner_name)) throw new D.UserError('Enter the admin and owner names.');
  const ownerDentist = b.owner_is_dentist === '1';
  if (ownerDentist && (!text(b.owner_qualification) || !text(b.owner_reg))) throw new D.UserError('A dentist-owner needs a qualification and council registration number.');
  const hours = {};
  for (const [d] of DAYS) { const o = b[`open${d}`], c = b[`close${d}`]; if (o && c) { if (o >= c) throw new D.UserError('Closing time must be after opening time.'); hours[d] = [o, c]; } }
  const list = (k) => [].concat(b[k] ?? []);
  const staff = list('staff_name').map((n, i) => ({ name: text(n), role: list('staff_role')[i], email: text(list('staff_email')[i]), password: list('staff_password')[i], qualification: text(list('staff_qualification')[i], 80), councilReg: text(list('staff_reg')[i], 40) })).filter((s) => s.name || s.email);
  const logo = b.logo ? fromDataUrl(b.logo, { maxBytes: 400_000 }) : null;
  if (b.logo && !logo) throw new D.UserError('The logo must be a PNG or JPG under 400 KB.');

  const out = db.tx(() => {
    const adminId = createUser({ name: text(b.admin_name), email: b.admin_email, password: b.admin_password });
    const ownerId = createUser({ name: text(b.owner_name), email: b.owner_email, password: b.owner_password });
    const plan = b.plan === 'core' ? 'core' : 'retain';
    const c = createClinic({ name, city: text(b.city, 60), address: text(b.address, 300), phone, plan, ownerUserId: ownerId, ownerIsDentist: ownerDentist });
    db.run(`UPDATE clinics SET default_lang = ?, accent = ?, founding = ?, discover = ?, studio = ?, hours_json = ?, slot_minutes = ?, reminder_days_before = ?, postop_hours = ?, fee_recall = ?, trial_ends_on = ? WHERE id = ?`,
      LANGS[b.lang] ? b.lang : 'en', ACCENTS[b.accent] ? b.accent : 'cobalt', b.founding ? 1 : 0, b.discover ? 1 : 0, b.studio ? 1 : 0, JSON.stringify(hours),
      num(b.slot, 10, 120, 'Appointment length'), num(b.reminderDays, 1, 7, 'Reminder days'), num(b.postop, 6, 96, 'Post-op hours'), num(b.feeRecall, 0, 100000, 'Recall fee'), addDaysDate(localDate(), 14), c.clinicId);
    addMembership(adminId, c.clinicId, 'admin');
    db.run('UPDATE users SET must_change_password = 1 WHERE id = ?', ownerId);
    if (ownerDentist) db.run('UPDATE memberships SET qualification = ?, council_reg = ? WHERE user_id = ? AND clinic_id = ?', text(b.owner_qualification, 80), text(b.owner_reg, 40), ownerId, c.clinicId);
    for (const s of staff) {
      if (!['dentist', 'front_desk', 'lab'].includes(s.role)) throw new D.UserError('Choose a role for each staff member.');
      if (!s.name) throw new D.UserError('Enter a name for each staff member.');
      const uid = createUser({ name: s.name, email: s.email, password: s.password });
      db.run('UPDATE users SET must_change_password = 1 WHERE id = ?', uid);
      addMembership(uid, c.clinicId, s.role, s.role === 'dentist' ? s : {});
    }
    return { adminId, ...c };
  });
  if (logo) db.run('UPDATE clinics SET logo_path = ?, logo_mime = ? WHERE id = ?', saveFile(out.clinicId, logo.buf), logo.mime, out.clinicId);
  if (b.demo === '1') loadStarterData(D.getClinic(out.clinicId));
  audit({ clinicId: out.clinicId, actorType: 'staff', actorId: out.adminId, action: 'clinic.onboarded', meta: { at: nowIso() } });
  const s = createSession({ kind: 'staff', userId: out.adminId, clinicId: out.clinicId });
  res.cookie(STAFF_COOKIE, s.value, cookieOpts(s.maxAgeSec));
  res.flash('Clinic created. Work through the setup checklist, then hand the owner their temporary password.');
  res.redirect('/app/setup');
});
