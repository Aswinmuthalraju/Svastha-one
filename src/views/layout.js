import { html, raw, esc } from '../lib/html.js';
import * as db from '../db.js';
import { ROLE_LABEL, planAllows, homeFor } from '../lib/roles.js';
import { translator, tamilAvailable, UI_LANGS, translateHtml, clientTranslations } from '../lib/i18n.js';
import { localDate, localToIso, addDaysDate, showTime } from '../lib/dates.js';
import { config } from '../config.js';

/* ---------- icons (stroke icons, 24px grid) ---------- */
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  queue: 'M4 6h16M4 12h10M4 18h6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  users: 'M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 20v-2a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8',
  track: 'M4 12h4l2-6 4 12 2-6h4',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
  recall: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3',
  chat: 'M4 5h16v11H9l-5 4z',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  team: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21v-1a6 6 0 0112 0v1M18 8v6M21 11h-6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.5 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.5 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
  building: 'M4 21V4h10v17M14 9h6v12M8 8h2M8 12h2M8 16h2M17 13h0M17 17h0M2 21h20',
  out: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12l5 5 9-10',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7.5 15h9',
  rupee: 'M7 5h10M7 9h10M7 5h3a4 4 0 010 8H7l7 7',
  wallet: 'M4 7h15a1 1 0 011 1v11H4a1 1 0 01-1-1V6a2 2 0 012-2h12M16 13h2',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  brush: 'M14 4l6 6-8 8H6v-6zM4 22h16',
  scale: 'M12 3v18M7 21h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 21v-1a7 7 0 0114 0v1',
  bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35',
  arrowLeft: 'M19 12H5M12 19l-7-7 7-7',
  arrowUpRight: 'M7 17L17 7M7 7h10v10',
  sparkle: 'M12 3l1.8 4.8L18.5 9.5l-4.7 1.7L12 16l-1.8-4.8L5.5 9.5l4.7-1.7z',
  chevDown: 'M6 9l6 6 6-6',
  wrench: 'M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z',
  tooth: 'M7 4c-2 0-3 2-3 4.5 0 3 1.5 5 2 8 .4 2.5 1 4.5 2 4.5s1.5-2.5 2.5-4.5c.4-.8 2.6-.8 3 0 1 2 1.5 4.5 2.5 4.5s1.6-2 2-4.5c.5-3 2-5 2-8C20 6 19 4 17 4c-1.8 0-3 1-5 1S8.8 4 7 4z'
};
export const icon = (name) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${P[name] || P.file}"/></svg>`);

const FONTS = '<link rel="preload" href="/fonts/AtkinsonHyperlegible-400.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/css/app.css?v=17">';
const ICONS = '<link rel="icon" href="/icons/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icons/icon-192.png">';
const HEAD = (title, extra = '', description = '') => {
  const hasDesc = /name=["']description["']/i.test(extra);
  const descTag = hasDesc ? '' : `<meta name="description" content="${esc(description || `${title} — Svastha One dental practice workspace`)}">`;
  return html`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${title}</title><meta name="theme-color" content="#F4F5F4">${raw(descTag)}${raw(FONTS)}${raw(ICONS)}${raw(extra)}`;
};

export function document_({ title, lang = 'en', bodyClass = '', head = '', description = '', body, scripts = true }) {
  const i18nJson = scripts ? JSON.stringify(clientTranslations(lang)).replace(/</g, '\\u003c') : '';
  const rendered = '<!doctype html>' + html`<html lang="${lang}" data-theme="light"><head>${HEAD(title, head, description)}</head><body class="${bodyClass}"><a class="skip" href="#main">${translator(lang)('Skip to content')}</a>${body}${scripts ? raw(`<script type="application/json" id="sv-i18n">${i18nJson}</script><script src="/js/app.js?v=8" defer></script>`) : ''}</body></html>`;
  return translateHtml(rendered, lang);
}

export { planAllows };
export const ACCENTS = { cobalt: 'Cobalt', teal: 'Teal', plum: 'Plum', forest: 'Forest', brick: 'Brick' };
const accentClass = (clinic) => `accent-${ACCENTS[clinic?.accent] ? clinic.accent : 'cobalt'}`;
export const clinicLogo = (clinic, cls = 'logo') => (clinic.logo_path ? html`<img class="${cls}" src="/logo/${clinic.id}" alt="${clinic.name} logo">` : '');

/** EN | தமிழ் switch. Posts so it works without script. */
export function langToggle(lang, back = '') {
  if (!tamilAvailable()) return '';
  return html`<form method="post" action="/lang" class="lang-toggle" aria-label="Screen language"><input type="hidden" name="back" value="${back}">${Object.entries(UI_LANGS).map(([k, v]) => html`<button type="submit" name="lang" value="${k}" lang="${k}" ${k === lang ? raw('aria-pressed="true"') : raw('aria-pressed="false"')}>${k === 'en' ? 'EN' : v}</button>`)}</form>`;
}
const draftNote = (lang) => (lang === 'ta' && config.uiTamil === 'preview' ? html`<p class="draft-note" lang="en">Tamil screens are a draft awaiting native speaker review. Untranslated text appears in English.</p>` : '');

export function roleChip(membership, t = (x) => x) {
  const label = membership.role === 'owner' && membership.is_dentist ? 'Owner + Dentist' : ROLE_LABEL[membership.role];
  const short = { admin: 'ADM', owner: 'OWN', dentist: 'DR', front_desk: 'DESK', lab: 'LAB' }[membership.role];
  return html`<span class="role-chip role-${membership.role}" data-short="${short}" title="${t(label)}"><span>${t(label)}</span></span>`;
}

/* ---------- staff shell ---------- */
function primaryNavItems(req) {
  const { clinic, role, can } = req.staff;
  const count = (sql) => db.get(sql, clinic.id).n;
  const retention = planAllows(clinic, 'retention');
  const item = (href, label, ic, cap, extra = {}) => ({ href, label, icon: ic, cap, ...extra });

  if (role === 'lab') {
    return [
      item('/app/lab', 'Lab queue', 'flask', 'lab_view', {
        exact: true,
        count: count("SELECT COUNT(*) AS n FROM lab_orders WHERE clinic_id = ? AND status IN ('requested','in_progress')")
      }),
      item('/app/lab/done', 'Completed', 'check', 'lab_view')
    ];
  }

  const openCalls = retention && can('calls') ? count('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL') : 0;
  const openLab = can('lab_view') ? count("SELECT COUNT(*) AS n FROM lab_orders WHERE clinic_id = ? AND status IN ('requested','in_progress','rejected')") : 0;
  const eqDue = addDaysDate(localDate(), 7);
  const eqAlerts = can('equipment') ? db.get("SELECT COUNT(*) AS n FROM equipment WHERE clinic_id = ? AND (status != 'working' OR (next_service_due IS NOT NULL AND next_service_due <= ?))", clinic.id, eqDue).n : 0;
  const draftEdu = can('content') && planAllows(clinic, 'education') ? count("SELECT COUNT(*) AS n FROM articles WHERE clinic_id = ? AND status = 'draft'") : 0;

  const items = [
    item('/app', 'Today', 'home', 'appointments', { exact: true }),
    item('/app/appointments', 'Appointments', 'calendar', 'appointments', {
      match: ['/app/appointments', '/app/queue', '/app/calls', '/app/recalls'],
      count: openCalls
    }),
    item('/app/patients', 'Patients', 'users', 'patients', { match: ['/app/patients', '/app/consent'] }),
    item('/app/lab', 'Lab', 'flask', 'lab_view', { match: ['/app/lab'], count: role === 'dentist' ? 0 : openLab }),
    item('/app/equipment', 'Equipment', 'wrench', 'equipment', { match: ['/app/equipment'], count: eqAlerts }),
    item('/app/billing', 'Billing', 'rupee', 'billing', { match: ['/app/billing', '/app/finance'] }),
    item('/app/reports', 'Reports', 'chart', 'reports', { match: ['/app/reports', '/app/treatments', '/app/locations'] })
  ];

  if (can('settings') || can('setup')) {
    items.push(item('/app/settings', 'Settings', 'settings', null, {
      match: ['/app/settings', '/app/team', '/app/messages', '/app/content', '/app/setup']
    }));
  } else if (role === 'front_desk') {
    items.push(item('/app/messages', 'Messages', 'chat', 'messages', { match: ['/app/messages'] }));
  } else if (can('content') && planAllows(clinic, 'education')) {
    items.push(item('/app/content', 'Education', 'doc', 'content', { match: ['/app/content'], count: draftEdu }));
  }

  return items.filter((i) => !i.cap || can(i.cap));
}

function isNavActive(item, path) {
  if (item.exact) return path === item.href;
  const prefixes = item.match || [item.href];
  return prefixes.some((p) => path === p || path.startsWith(p + '/'));
}

function pillNavHtml(req) {
  const items = primaryNavItems(req);
  const path = req.baseUrl + (req.path === '/' ? '' : req.path);
  const link = (i) => html`<a href="${i.href}" title="${req.t(i.label)}" ${isNavActive(i, path) ? raw('aria-current="page"') : ''}><span>${req.t(i.label)}</span>${i.count ? html`<span class="d-pill-count" aria-label="${i.count} open">${i.count}</span>` : ''}</a>`;
  return html`<nav class="d-pill-nav" aria-label="Main"><div class="d-pill-track">${items.map(link)}</div></nav>`;
}

function mobileNavHtml(req) {
  const items = primaryNavItems(req);
  const path = req.baseUrl + (req.path === '/' ? '' : req.path);
  return html`<nav class="nav" aria-label="Mobile menu">${items.map((i) => html`<a href="${i.href}" title="${req.t(i.label)}" ${isNavActive(i, path) ? raw('aria-current="page"') : ''}>${icon(i.icon)}<span>${req.t(i.label)}</span>${i.count ? html`<span class="count" aria-label="${i.count} open">${i.count}</span>` : ''}</a>`)}<hr><a href="/app/my-settings" title="${req.t('My settings')}" ${path === '/app/my-settings' ? raw('aria-current="page"') : ''}>${icon('user')}<span>${req.t('My settings')}</span></a></nav>`;
}

export function subNav(req, items) {
  const visible = items.filter(Boolean);
  if (visible.length <= 1) return '';
  const path = req.baseUrl + (req.path === '/' ? '' : req.path);
  const active = (i) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + '/'));
  return html`<nav class="tabs subnav" aria-label="Section navigation">${visible.map((i) => html`<a href="${i.href}" ${active(i) ? raw('aria-current="page"') : ''}>${req.t(i.label)}${i.count ? html` <span class="mono small muted">(${i.count})</span>` : ''}</a>`)}</nav>`;
}

export function dailySubNav(req) {
  const { clinic, can } = req.staff;
  const retention = planAllows(clinic, 'retention');
  const openCalls = retention && can('calls') ? db.get('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL', clinic.id).n : 0;
  return subNav(req, [
    can('appointments') && { href: '/app/appointments', label: 'Schedule', exact: true },
    can('queue') && { href: '/app/queue', label: 'Queue', exact: true },
    retention && can('calls') && { href: '/app/calls', label: 'Call today', count: openCalls },
    retention && can('calls') && { href: '/app/recalls', label: 'Recalls' },
    !can('reports') && can('treatments') && { href: '/app/treatments', label: 'Treatments' }
  ]);
}

export function billingSubNav(req) {
  const { can } = req.staff;
  return subNav(req, [
    can('billing') && { href: '/app/billing', label: 'Billing', exact: true },
    can('finance') && { href: '/app/finance', label: 'Income and expenses' },
    can('settings') && { href: '/app/billing/fees', label: 'Fee schedule' }
  ]);
}

export function reportsSubNav(req) {
  const { role, memberships, can } = req.staff;
  const branches = memberships.filter((m) => m.role === role).length;
  return subNav(req, [
    can('reports') && { href: '/app/reports', label: 'Reports', exact: true },
    can('treatments') && { href: '/app/treatments', label: 'Treatments' },
    can('locations') && (branches > 1 || role === 'admin') && { href: '/app/locations', label: 'All locations' }
  ]);
}

export function settingsSubNav(req) {
  const { clinic, can } = req.staff;
  return subNav(req, [
    can('settings') && { href: '/app/settings', label: 'Settings', exact: true },
    can('settings') && { href: '/app/team', label: 'Team' },
    can('messages') && { href: '/app/messages', label: 'Messages' },
    can('content') && planAllows(clinic, 'education') && { href: '/app/content', label: 'Education' },
    can('setup') && { href: '/app/setup', label: 'Setup checklist' }
  ]);
}

const initials = (name) => String(name || 'S').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

function liveRail(req) {
  const { clinic, role, can } = req.staff;
  const t = req.t;
  if (role === 'lab') {
    const orders = db.all(`SELECT o.*, p.name AS pname FROM lab_orders o JOIN patients p ON p.id = o.patient_id
      WHERE o.clinic_id = ? AND o.status IN ('requested','in_progress','rejected') ORDER BY CASE o.urgency WHEN 'urgent' THEN 0 ELSE 1 END, o.created_at LIMIT 14`, clinic.id);
    return html`<div class="d-rail-head"><h2>${t('Lab queue')}</h2><span class="d-rail-count">${orders.length}</span></div>
      <div class="d-rail-search">${icon('search')}<input type="search" id="rail-search-lab" name="railSearch" placeholder="Search order or patient" aria-label="Search lab queue" data-rail-search></div>
      <div class="d-rail-list">${orders.length ? orders.map((o, idx) => html`<a class="d-qcard pastel-${idx % 3} ${o.urgency === 'urgent' ? 'urgent' : ''}" href="/app/lab/${o.id}" data-rail-card data-status="${o.status}" data-q="${o.order_code.toLowerCase()} ${o.pname.toLowerCase()} ${o.test_type.toLowerCase()}">
        <div class="d-qcard-top"><div class="d-avatar">${initials(o.pname)}</div><div class="d-qcard-info"><strong>${o.pname}</strong><small>${o.test_type}</small></div><span class="d-qcard-num mono">${o.order_code.split('-').pop()}</span></div>
        <div class="d-qcard-foot">${statusChip(o.status, t)}${o.urgency === 'urgent' ? chip('Urgent', 'alert') : ''}</div>
      </a>`) : html`<div class="empty"><b>No open orders</b>New orders appear here.</div>`}</div>`;
  }
  if (role === 'admin') {
    const erasures = db.all(`SELECT t.id, t.patient_id, p.name AS pname, t.approved_at FROM tasks t JOIN patients p ON p.id = t.patient_id WHERE t.clinic_id = ? AND t.kind = 'erasure_request' AND t.resolved_at IS NULL ORDER BY t.created_at DESC LIMIT 10`, clinic.id);
    const gaps = db.all(`SELECT u.name, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.clinic_id = ? AND m.active = 1 AND (m.role = 'dentist' OR (m.role = 'owner' AND m.is_dentist = 1)) AND (m.qualification IS NULL OR m.council_reg IS NULL)`, clinic.id);
    return html`<div class="d-rail-head"><h2>Admin Queue</h2><span class="d-rail-count">${erasures.length + gaps.length}</span></div>
      <div class="d-rail-list">
        ${erasures.map((e, idx) => html`<a class="d-qcard pastel-${idx % 3}" href="/app/patients/${e.patient_id}">
          <div class="d-qcard-top"><div class="d-avatar">${initials(e.pname)}</div><div class="d-qcard-info"><strong>${e.pname}</strong><small>${e.approved_at ? 'Ready for admin erasure' : 'Awaiting owner approval'}</small></div></div>
        </a>`)}
        ${gaps.map((g) => html`<a class="d-qcard pastel-1" href="/app/team">
          <div class="d-qcard-top"><div class="d-avatar">${initials(g.name)}</div><div class="d-qcard-info"><strong>${g.name}</strong><small>Missing qualification / reg no.</small></div></div>
        </a>`)}
        ${!erasures.length && !gaps.length ? html`<div class="empty"><b>All clear</b>No pending credential gaps or erasures.</div>` : ''}
      </div>`;
  }
  const today = localDate();
  const from = localToIso(today, '00:00');
  const to = localToIso(addDaysDate(today, 1), '00:00');
  const appts = db.all(`SELECT a.id, a.patient_id, a.starts_at, a.reason, a.status, p.name AS pname
    FROM appointments a JOIN patients p ON p.id = a.patient_id
    WHERE a.clinic_id = ? AND a.starts_at >= ? AND a.starts_at < ? AND a.status != 'cancelled'
    ORDER BY CASE a.status WHEN 'arrived' THEN 0 WHEN 'in_consult' THEN 1 WHEN 'booked' THEN 2 ELSE 3 END, a.starts_at LIMIT 24`, clinic.id, from, to);
  const nextAction = { booked: ['arrived', t('Arrived')], arrived: ['in_consult', t('Start consult')], in_consult: ['done', t('Finish')] };
  return html`<div class="d-rail-head"><h2>Patient Queue</h2><span class="d-rail-count">${appts.filter((a) => a.status !== 'done' && a.status !== 'no_show').length}</span></div>
    <div class="d-rail-search">${icon('search')}<input type="search" id="rail-search-queue" name="railSearch" placeholder="Search for patient" aria-label="Search for patient" data-rail-search></div>
    <div class="d-rail-filters" role="group" aria-label="Filter queue">
      <button type="button" class="active" data-rail-filter="all">All</button>
      <button type="button" data-rail-filter="booked">Booked</button>
      <button type="button" data-rail-filter="arrived">Waiting</button>
    </div>
    <div class="d-rail-list">
      ${appts.length ? appts.map((a, idx) => {
        const act = can('appointments') ? nextAction[a.status] : null;
        return html`<div class="d-qcard pastel-${idx % 3}" data-rail-card data-status="${a.status}" data-q="${a.pname.toLowerCase()} ${(a.reason || '').toLowerCase()}">
          <div class="d-qcard-top">
            <div class="d-avatar">${initials(a.pname)}</div>
            <div class="d-qcard-info"><a class="d-qcard-name" href="/app/patients/${a.patient_id}">${a.pname}</a><small>${a.reason || 'Visit'} · ${showTime(a.starts_at)}</small></div>
            <span class="d-qcard-num mono">${String(idx + 1).padStart(2, '0')}</span>
          </div>
          <div class="d-qcard-foot">
            ${statusChip(a.status, t)}
            <span class="d-qcard-btns">
              <a class="d-icon-btn" href="/app/patients/${a.patient_id}" title="Open patient record">${icon('file')}</a>
              ${act ? html`<form method="post" action="/app/appointments/${a.id}/advance" class="inline-form"><input type="hidden" name="status" value="${act[0]}"><button class="d-pill-act" type="submit">${act[1]}</button></form>` : ''}
            </span>
          </div>
        </div>`;
      }) : html`<div class="empty"><b>Queue is clear</b>No appointments booked today.</div>`}
    </div>`;
}

function notificationsPopover(req) {
  const { clinic, role } = req.staff;
  const alerts = [];
  const tasks = db.get('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL', clinic.id).n;
  if (tasks && role !== 'lab') alerts.push({ href: '/app/calls', label: `${tasks} open call-today item${tasks > 1 ? 's' : ''}` });
  if (['owner', 'dentist'].includes(role) && planAllows(clinic, 'education')) {
    const drafts = db.get("SELECT COUNT(*) AS n FROM articles WHERE clinic_id = ? AND status = 'draft'", clinic.id).n;
    if (drafts) alerts.push({ href: '/app/content', label: `${drafts} education draft${drafts > 1 ? 's' : ''} awaiting approval` });
  }
  const readyLab = db.get("SELECT COUNT(*) AS n FROM lab_orders WHERE clinic_id = ? AND status = 'completed' AND delivery = 'print'", clinic.id).n;
  if (readyLab && role === 'front_desk') alerts.push({ href: '/app/lab/done', label: `${readyLab} lab report${readyLab > 1 ? 's' : ''} ready to print` });
  const openLab = db.get("SELECT COUNT(*) AS n FROM lab_orders WHERE clinic_id = ? AND status IN ('requested','in_progress')", clinic.id).n;
  if (openLab && role === 'lab') alerts.push({ href: '/app/lab', label: `${openLab} open lab order${openLab > 1 ? 's' : ''}` });
  if (role !== 'lab') {
    const eqSoon = addDaysDate(localDate(), 7);
    const eqWarn = db.get("SELECT COUNT(*) AS n FROM equipment WHERE clinic_id = ? AND (status != 'working' OR (next_service_due IS NOT NULL AND next_service_due <= ?))", clinic.id, eqSoon).n;
    if (eqWarn) alerts.push({ href: '/app/equipment?filter=attention', label: `${eqWarn} equipment item${eqWarn > 1 ? 's' : ''} need attention` });
  }
  return html`<details class="d-pop"><summary class="d-circle-btn" aria-label="Notifications">${icon('bell')}${alerts.length ? html`<span class="d-bell-dot" aria-hidden="true"></span>` : ''}</summary>
    <div class="d-pop-menu right">${alerts.length ? alerts.map((a) => html`<a href="${a.href}">${a.label}</a>`) : html`<span class="small muted" style="padding:8px 10px;display:block">No new alerts</span>`}</div></details>`;
}

export function flashBox(req) {
  return req.flash ? html`<div class="flash ${req.flash.type === 'error' ? 'error' : ''}" role="${req.flash.type === 'error' ? 'alert' : 'status'}">${req.flash.msg}</div>` : '';
}

export function staffPage(req, { title, body, showRail: railOpt } = {}) {
  const { user, clinic, membership, memberships, role } = req.staff;
  const t = req.t;
  const path = req.baseUrl + (req.path === '/' ? '' : req.path);
  const showRail = railOpt ?? false; // the live queue is a slide-out drawer on every page, never a column that squeezes the work area
  const switcher = (key) => (memberships.length > 1
    ? html`<form method="post" action="/app/switch" class="d-clinic-switch"><label class="sr-only" for="cs-${key}">${t('Clinic')}</label><select id="cs-${key}" name="clinicId" aria-label="${t('Clinic')}" data-autosubmit>${memberships.map((m) => html`<option value="${m.clinic_id}" ${m.clinic_id === clinic.id ? raw('selected') : ''}>${m.clinic_name}</option>`)}</select><noscript><button class="btn sm" type="submit">Switch</button></noscript></form>`
    : html`<span class="d-clinic-pill">${clinic.name}</span>`);
  const brand = html`<a class="brand" href="${homeFor(role)}">${clinicLogo(clinic, 'logo sm')}<span>Svastha One</span></a>`;
  const banners = html`${draftNote(req.lang)}${user.must_change_password ? html`<div class="callout" style="margin-bottom:18px">You are using a temporary password. <a href="/app/my-settings">Choose your own</a>.</div>` : ''}`;
  return document_({
    title: `${title} · ${clinic.name}`, lang: req.lang, bodyClass: `staff d-app-body ${accentClass(clinic)}`,
    head: '<link rel="manifest" href="/staff.webmanifest">',
    body: html`<div class="d-app" data-greet-id="${user.id}" data-greet-user="${user.name}" data-greet-clinic="${clinic.name}">
      <header class="d-header">
        <div class="d-header-left">
          ${brand}${switcher('head')}
        </div>
        ${pillNavHtml(req)}
        <div class="d-header-right">
          <button type="button" class="d-circle-btn" data-rail-toggle title="${role === 'lab' ? t('Lab queue') : t('Today\'s queue')}" aria-label="${role === 'lab' ? t('Lab queue') : t('Today\'s queue')}">${icon('queue')}</button>
          ${langToggle(req.lang)}
          ${notificationsPopover(req)}
          <details class="d-pop d-user-pop">
            <summary class="d-user-btn">${html`<span class="d-user-av">${initials(user.name)}</span>`}${roleChip(membership, t)}</summary>
            <div class="d-pop-menu right">
              <div class="d-pop-head"><span class="d-user-av">${initials(user.name)}</span><div class="d-pop-who"><strong>${user.name}</strong>${roleChip(membership, t)}</div></div>
              <a href="/app/my-settings">${icon('settings')}<span>${t('My settings')}</span></a>
              <form method="post" action="/logout"><button class="d-pop-logout" type="submit">${icon('out')}<span>${t('Sign out')}</span></button></form>
            </div>
          </details>
          <details class="d-pop d-mobile-nav">
            <summary class="d-circle-btn" aria-label="${t('Menu')}">${icon('list')}</summary>
            <div class="d-pop-menu right d-mobile-drawer">${langToggle(req.lang)}${switcher('menu')}${mobileNavHtml(req)}</div>
          </details>
        </div>
      </header>
      <div class="d-shell ${showRail ? '' : 'd-shell--wide'}">
        <aside class="d-rail" aria-label="Live queue">${liveRail(req)}</aside>
        <div class="d-rail-backdrop" data-rail-close></div>
        <main id="main" class="main d-main">${flashBox(req)}${banners}${body}</main>
      </div>
    </div>`
  });
}

export function authPage({ title, body, lang = 'en', clinic = null, wide = false, head = '', bodyClass = '' }) {
  return document_({ title, lang, head, bodyClass: `${bodyClass} ${accentClass(clinic)}`.trim(), body: html`<main id="main" class="center-page"><div class="auth-card ${wide ? 'wide' : ''}"><a class="brand" href="/">Svastha One</a>${draftNote(lang)}${body}</div></main>` });
}

export function greetingPage({ title, body, lang = 'en', clinic = null, head = '' }) {
  return document_({ title, lang, head, bodyClass: `greet-page ${accentClass(clinic)}`, body: html`${draftNote(lang)}${body}` });
}

export function publicPage({ title, lang = 'en', description = '', head = '', body, nav = '', clinic = null }) {
  return document_({
    title, lang, bodyClass: accentClass(clinic),
    head: (description ? `<meta name="description" content="${esc(description)}">` : '') + head,
    body: html`<div class="pub">${nav}<main id="main">${body}</main></div>`
  });
}

export function patientPage(req, { title, body, tab = '', clinic = null, patient = null, alerts = [] }) {
  const t = req.t;
  const whoQ = (patient?.id && req.family?.length > 1) ? `?who=${encodeURIComponent(patient.id)}` : '';
  const tabs = [['/p', 'Home', 'home', 'home'], ['/p/teeth', 'My Teeth', 'tooth', 'teeth'], ['/p/appointments', 'Visits', 'calendar', 'appointments'], ['/p/records', 'Records', 'file', 'records'], ['/p/privacy', 'Privacy', 'shield', 'privacy']];
  const topNav = html`<nav class="pa-top-nav" aria-label="Main navigation">${tabs.map(([href, label, ic, key]) => html`<a href="${href}${whoQ}" ${tab === key ? raw('aria-current="page"') : ''}>${icon(ic)}<span>${t(label)}</span></a>`)}</nav>`;
  const pName = patient?.name || req.patientClinic?.name || 'Svastha One';
  const leftHead = tab === 'home'
    ? html`<div class="pa-head-left"><div class="pa-avatar" aria-hidden="true">${initials(pName)}</div><div class="pa-welcome"><small>${t('Welcome Back')}</small><strong>${pName}</strong></div></div>`
    : html`<div class="pa-head-left"><a class="pa-circle-btn" href="/p${whoQ}" aria-label="${t('Back')}">${icon('arrowLeft')}</a><h1 class="pa-page-title">${t(title)}</h1></div>`;
  const bellPop = html`<details class="pa-pop"><summary class="pa-circle-btn" aria-label="${t('Notifications')}">${icon('bell')}${alerts.length ? html`<span class="pa-bell-dot" aria-hidden="true"></span>` : ''}</summary>
    <div class="pa-pop-menu"><h4>${t('Notifications')}</h4>${alerts.length ? alerts.map((a) => html`<a class="pa-pop-item" href="${a.href}"><span>${a.label}</span>${icon('arrowUpRight')}</a>`) : html`<p class="small muted" style="margin:4px 0">${t('No new reminders')}</p>`}</div></details>`;
  return document_({
    title: `${t(title)} · ${req.patientClinic?.name || 'Svastha One'}`, lang: req.lang, bodyClass: `patient ${accentClass(clinic)}`,
    head: '<link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/patient-css/patient.css?v=6"><meta name="apple-mobile-web-app-capable" content="yes">',
    body: html`<div class="pa"><header class="pa-head">${leftHead}${topNav}<div class="pa-head-right">${req.patientClinics?.length > 1
      ? html`<form method="post" action="/p/switch"><label class="sr-only" for="pc">${t('Clinic')}</label><select id="pc" name="clinicId" class="pa-clinic-pill" aria-label="${t('Clinic')}" data-autosubmit>${req.patientClinics.map((c) => html`<option value="${c.id}" ${c.id === req.patientClinic.id ? raw('selected') : ''}>${c.name}</option>`)}</select></form>`
      : ''}${bellPop}</div></header>
      <main id="main">${flashBox(req)}${draftNote(req.lang)}${body}</main></div>
      <nav class="pa-nav" aria-label="App">${tabs.map(([href, label, ic, key]) => html`<a href="${href}${whoQ}" aria-label="${t(label)}" title="${t(label)}" ${tab === key ? raw('aria-current="page"') : ''}>${icon(ic)}<span>${t(label)}</span></a>`)}</nav>`
  });
}

/* ---------- small shared components ---------- */
export function pageHead(title, sub, actions) {
  return html`<div class="page-head"><div><h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</div>${actions ? html`<div class="row">${actions}</div>` : ''}</div>`;
}
export const empty = (title, text) => html`<div class="empty"><b>${title}</b>${text}</div>`;
export const chip = (text, kind = '') => html`<span class="chip ${kind}">${text}</span>`;

const STATUS_CHIP = {
  booked: ['Booked', 'accent'], arrived: ['Waiting', 'warn'], in_consult: ['In consult', 'accent'], done: ['Done', 'ok'],
  no_show: ['No-show', 'alert'], cancelled: ['Cancelled', ''],
  scheduled: ['Scheduled', 'accent'], confirmed: ['Confirmed', 'ok'], reschedule_requested: ['Wants to move', 'warn'], no_reply: ['No reply', 'alert'], missed: ['Missed', 'alert'], unscheduled: ['Not scheduled', ''],
  active: ['Active', 'accent'], completed: ['Completed', 'ok'], abandoned: ['Abandoned', 'alert'],
  pending: ['Upcoming', ''], nudged: ['Nudged', 'accent'], lapsed: ['Lapsed', 'alert'],
  requested: ['Requested', 'accent'], in_progress: ['In progress', 'warn'], rejected: ['Re-collect needed', 'alert'],
  open: ['Open', 'warn'], paid: ['Paid', 'ok'], void: ['Void', '']
};
export const statusChip = (s, t = (x) => x) => { const [label, k] = STATUS_CHIP[s] || [s, '']; return chip(t(label), k); };

export const TASK_LABEL = { no_reply: 'No reply', no_show: 'No-show', lapsed_recall: 'Lapsed recall', postop_flag: 'Post-op flag', reschedule: 'Wants to reschedule', erasure_request: 'Data deletion request', enquiry: 'WhatsApp question' };
export const TASK_KIND = { no_reply: 'alert', no_show: 'alert', lapsed_recall: 'warn', postop_flag: 'alert', reschedule: 'accent', erasure_request: 'warn', enquiry: 'accent' };

export function track(sittings) {
  return html`<div class="track" role="list" aria-label="Sittings">${sittings.map((s) => html`<span role="listitem" class="dot ${s.status}" title="Sitting ${s.seq}: ${s.status.replaceAll('_', ' ')}">${s.seq}</span>`)}</div>`;
}
export const rupees = (n) => (n < 0 ? '−₹' : '₹') + new Intl.NumberFormat('en-IN').format(Math.abs(Math.round(n || 0)));
export const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
export const stat = (label, value, small = '', kind = '', href = '') => html`<div class="stat ${kind}"><span class="label">${label}</span><b>${value}</b>${small ? html`<small>${small}</small>` : ''}${href ? html`<small><a href="${href}">Open</a></small>` : ''}</div>`;
