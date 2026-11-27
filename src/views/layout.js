import { html, raw, esc } from '../lib/html.js';
import * as db from '../db.js';
import { can } from '../lib/auth.js';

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
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2'
};
export const icon = (name) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${P[name] || P.file}"/></svg>`);

const FONTS = '<link rel="preload" href="/fonts/AtkinsonHyperlegible-400.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/css/app.css?v=1">';
const HEAD = (title, extra = '') => html`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${title}</title><meta name="theme-color" content="#EBF0F1">${raw(FONTS)}${raw(extra)}`;

export function document_({ title, bodyClass = '', head = '', body, scripts = true }) {
  return '<!doctype html>' + html`<html lang="en"><head>${HEAD(title, head)}</head><body class="${bodyClass}"><a class="skip" href="#main">Skip to content</a>${body}${scripts ? raw('<script src="/js/app.js" defer></script>') : ''}</body></html>`;
}

/* ---------- plan gating ---------- */
const PLAN_RANK = { starter: 1, growth: 2, multi: 3 };
export const planAllows = (clinic, min) => PLAN_RANK[clinic.plan] >= PLAN_RANK[min];

/* ---------- staff shell ---------- */
function navItems(req) {
  const { clinic, role, memberships } = req.staff;
  const open = db.get('SELECT COUNT(*) AS n FROM tasks WHERE clinic_id = ? AND resolved_at IS NULL', clinic.id).n;
  const items = [
    { h: 'Daily' },
    { href: '/app', label: 'Today', icon: 'home', perm: 'appointments', exact: true },
    { href: '/app/queue', label: 'Queue', icon: 'queue', perm: 'queue' },
    { href: '/app/calls', label: 'Call today', icon: 'phone', perm: 'calls', count: open },
    { href: '/app/appointments', label: 'Appointments', icon: 'calendar', perm: 'appointments' },
    { h: 'Patients' },
    { href: '/app/patients', label: 'Patients', icon: 'users', perm: 'patients' },
    { href: '/app/treatments', label: 'Treatments', icon: 'track', perm: 'treatments' },
    { href: '/app/recalls', label: 'Recalls', icon: 'recall', perm: 'calls' },
    { href: '/app/messages', label: 'Messages', icon: 'chat', perm: 'messages' },
    { h: 'Clinic' },
    { href: '/app/reports', label: 'Reports', icon: 'chart', perm: 'reports' },
    { href: '/app/website', label: 'Website', icon: 'globe', perm: 'content', plan: 'growth' },
    { href: '/app/content', label: 'Education', icon: 'doc', perm: 'content', plan: 'growth' },
    { href: '/app/team', label: 'Team', icon: 'team', perm: 'settings' },
    { href: '/app/import', label: 'Import', icon: 'upload', perm: 'patients' },
    { href: '/app/settings', label: 'Settings', icon: 'settings', perm: 'settings' }
  ];
  if (memberships.filter((m) => m.role === 'owner').length > 1 || clinic.plan === 'multi')
    items.splice(items.length - 4, 0, { href: '/app/locations', label: 'All locations', icon: 'building', perm: 'settings' });
  return items.filter((i) => i.h || (can(role, i.perm) && (!i.plan || planAllows(clinic, i.plan))));
}

function navHtml(req, path) {
  const items = navItems(req);
  // Drop headings that have no items under them.
  const clean = items.filter((it, i) => !it.h || (items[i + 1] && !items[i + 1].h));
  return html`<nav class="nav" aria-label="Main">${clean.map((i) => i.h
    ? html`<h4>${i.h}</h4>`
    : html`<a href="${i.href}" ${(i.exact ? path === i.href : path === i.href || path.startsWith(i.href + '/')) ? raw('aria-current="page"') : ''}>${icon(i.icon)}<span>${i.label}</span>${i.count ? html`<span class="count" aria-label="${i.count} open">${i.count}</span>` : ''}</a>`)}</nav>`;
}

export function staffPage(req, { title, body, wide = false }) {
  const { user, clinic, role, memberships } = req.staff;
  const roleLabel = { owner: 'Owner', dentist: 'Dentist', front_desk: 'Front desk' }[role];
  const switcher = memberships.length > 1
    ? html`<form method="post" action="/app/switch" class="clinic-switch"><label class="mono" for="cs${wide ? 'w' : ''}">Clinic</label><select id="cs${wide ? 'w' : ''}" name="clinicId" data-autosubmit>${memberships.map((m) => html`<option value="${m.clinic_id}" ${m.clinic_id === clinic.id ? raw('selected') : ''}>${m.clinic_name}</option>`)}</select></form>`
    : html`<div class="clinic-switch"><div class="mono">Clinic</div><strong>${clinic.name}</strong></div>`;
  const foot = html`<div class="side-foot"><div><strong>${user.name}</strong></div><div>${roleLabel}</div><form method="post" action="/logout" style="margin-top:8px"><button class="btn sm quiet" type="submit">${icon('out')} Sign out</button></form></div>`;
  const side = html`<a class="brand" href="/app">Svastha One</a>${switcher}${navHtml(req, req.path)}${foot}`;
  const flash = req.flash ? html`<div class="flash ${req.flash.type === 'error' ? 'error' : ''}" role="${req.flash.type === 'error' ? 'alert' : 'status'}">${req.flash.msg}</div>` : '';
  return document_({
    title: `${title} · ${clinic.name}`,
    body: html`<div class="app"><aside class="side" aria-label="Sidebar">${side}</aside>
      <div><header class="topbar"><a class="brand" href="/app">Svastha One</a><details><summary>Menu</summary><div class="menu stack">${switcher}${navHtml(req, req.path)}${foot}</div></details></header>
      <main id="main" class="main">${flash}${body}</main></div></div>`
  });
}

export function authPage({ title, body }) {
  return document_({ title, body: html`<main id="main" class="center-page"><div class="auth-card"><a class="brand" href="/">Svastha One</a>${body}</div></main>` });
}

export function publicPage({ title, description = '', head = '', body, nav = '' }) {
  return document_({
    title,
    head: (description ? `<meta name="description" content="${esc(description)}">` : '') + head,
    body: html`<div class="pub">${nav}<main id="main">${body}</main></div>`
  });
}

export function patientPage(req, { title, body, tab = '' }) {
  const tabs = [['/p', 'Home', 'home', 'home'], ['/p/appointments', 'Visits', 'calendar', 'appointments'], ['/p/records', 'Records', 'file', 'records'], ['/p/privacy', 'Privacy', 'shield', 'privacy']];
  const flash = req.flash ? html`<div class="flash ${req.flash.type === 'error' ? 'error' : ''}" role="status">${req.flash.msg}</div>` : '';
  return document_({
    title: `${title} · Svastha One`, bodyClass: 'patient',
    head: '<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icons/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icons/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes">',
    body: html`<div class="pa"><header class="pa-head"><a class="brand" href="/p">Svastha One</a>${req.patientClinics?.length > 1
      ? html`<form method="post" action="/p/switch"><label class="hide" for="pc">Clinic</label><select id="pc" name="clinicId" data-autosubmit>${req.patientClinics.map((c) => html`<option value="${c.id}" ${c.id === req.patientClinic.id ? raw('selected') : ''}>${c.name}</option>`)}</select></form>`
      : html`<span class="muted small">${req.patientClinic?.name || ''}</span>`}</header>
      <main id="main">${flash}${body}</main></div>
      <nav class="pa-nav" aria-label="App">${tabs.map(([href, label, ic, key]) => html`<a href="${href}" ${tab === key ? raw('aria-current="page"') : ''}>${icon(ic)}<span>${label}</span></a>`)}</nav>`
  });
}

/* ---------- small shared components ---------- */
export const csrfless = '';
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
  pending: ['Upcoming', ''], nudged: ['Nudged', 'accent'], lapsed: ['Lapsed', 'alert']
};
export const statusChip = (s) => { const [t, k] = STATUS_CHIP[s] || [s, '']; return chip(t, k); };

export const TASK_LABEL = { no_reply: 'No reply', lapsed_recall: 'Lapsed recall', postop_flag: 'Post-op flag', reschedule: 'Wants to reschedule', erasure_request: 'Data deletion request' };
export const TASK_KIND = { no_reply: 'alert', lapsed_recall: 'warn', postop_flag: 'alert', reschedule: 'accent', erasure_request: 'warn' };

export function track(sittings) {
  return html`<div class="track" role="list" aria-label="Sittings">${sittings.map((s) => html`<span role="listitem" class="dot ${s.status}" title="Sitting ${s.seq}: ${s.status.replace('_', ' ')}">${s.seq}</span>`)}</div>`;
}
export const rupees = (n) => '₹' + new Intl.NumberFormat('en-IN').format(Math.round(n || 0));
