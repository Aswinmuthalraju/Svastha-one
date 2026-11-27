import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { html, raw, esc } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { config } from '../config.js';
import { publicPage, icon, rupees, chip } from '../views/layout.js';
import { verifyFileLink, safeEqual, rateLimit } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { localDate, localToIso, addDaysDate, showLocalDate, showDateTime, weekday } from '../lib/dates.js';
import { normalizePhone } from '../lib/phone.js';
import { LANGS } from '../lib/templates.js';

export const router = Router();

/* ---------- landing ---------- */
const nav = html`<header class="pub-head"><a class="brand" href="/" style="font:700 22px var(--f-display);color:var(--ink);text-decoration:none">Svastha One</a><nav aria-label="Site"><a href="#product">Product</a><a href="#pricing">Pricing</a><a href="#rules">Our rules</a><a href="/login">Sign in</a><a class="btn primary sm" href="/signup">Create a clinic</a></nav></header>`;

export const LANDING_COPY = {
  title: 'Svastha One, the digital front office for dental clinics',
  desc: 'Reminders, recalls, online booking and a patient app for dental clinics in India. One flat monthly fee. No commission.'
};

router.get('/', (req, res) => {
  res.send(publicPage({
    title: 'Svastha One', description: LANDING_COPY.desc, nav,
    body: html`<div class="hero"><p class="label" style="margin-bottom:18px">For dental clinics in India</p>
      <h1>Keep the patients you <em>already have.</em></h1>
      <p class="lede">Svastha One stops treatments from going unfinished, brings routine patients back on schedule, and gives every clinic a booking page patients can use from Google or WhatsApp. One flat monthly fee. No commission, ever.</p>
      <div class="cta"><a class="btn primary" href="/signup">Create your clinic</a><a class="btn" href="/p/login">Patient sign in</a></div></div>

      <section id="product"><h2>What it does</h2>
        <div class="ledger cols">
          <div><h3>Finishes treatments</h3><p>The dentist sets the next sitting date. The patient gets a WhatsApp reminder and replies 1 to confirm or 2 to move it. No reply means they appear on the clinic's Call today list.</p></div>
          <div><h3>Brings patients back</h3><p>Six-month cleanings and yearly check-ups are nudged in the patient's own language. Anyone who does not respond moves to a lapsed list for the team to call.</p></div>
          <div><h3>Shows what it earned</h3><p>The dashboard counts sittings and recalls that came back after a reminder and estimates the revenue from your own fees. That figure is the case for the subscription.</p></div>
          <div><h3>Takes bookings</h3><p>Patients pick a free slot from the clinic's link on Google, the website or WhatsApp. No urgency tricks and no hidden charges.</p></div>
          <div><h3>Gives patients their records</h3><p>A phone app, with no store download, holds appointments, prescriptions, X-rays and the treatment plan. Patients can download or ask to delete their data.</p></div>
          <div><h3>Keeps the website factual</h3><p>Doctor registration numbers, services, fee ranges and timings. A built-in check flags testimonials, superlatives and offers before anything is published.</p></div>
        </div></section>

      <section id="rules"><h2>Rules we hold ourselves to</h2>
        <div class="two-col"><ul class="plain" style="padding-left:18px;margin:0"><li>Flat fee. We never charge per patient, booking or lead.</li><li>Patient messages are about their care, never promotions.</li><li>No testimonials, before and after photos or procedure videos.</li><li>Clinical content goes live only after the clinic's dentist approves it.</li></ul>
          <ul class="plain" style="padding-left:18px;margin:0"><li>Patient data belongs to the clinic and the patient. We are the processor.</li><li>No identifiable patient data goes to any AI model.</li><li>Post-op check-ins are alerts for your team, not clinical monitoring.</li><li>We help you stay within the guidelines. We do not give legal advice.</li></ul></div></section>

      <section id="pricing"><h2>Pricing</h2><p class="muted" style="margin-bottom:16px">Pilot pricing, per clinic per month. Pilot clinics get the first two months free.</p>
        <div class="price-grid">
          <div class="price-card"><h3>Starter</h3><div class="p num">₹3,499</div><ul><li>Retention engine</li><li>WhatsApp reminders and recalls</li><li>Online booking page</li><li>Dashboard and patient app</li><li>500 messages a month</li></ul></div>
          <div class="price-card ink"><h3>Growth</h3><div class="p num">₹6,999</div><ul><li>Everything in Starter</li><li>Compliant clinic website</li><li>Education library</li><li>Team roles and monthly report</li><li>1,500 messages a month</li></ul></div>
          <div class="price-card"><h3>Multi-Location</h3><div class="p num">₹12,999+</div><ul><li>Everything in Growth</li><li>2 to 5 clinics in one view</li><li>Compare no-shows and recalls</li><li>Owner and manager access</li></ul></div>
        </div><p class="small muted" style="margin-top:12px">Setup and training, data migration and a compliance checklist review are available as one-time services.</p></section>
      <footer class="pub-foot"><div class="row between"><span>Svastha One</span><span><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span></div></footer>`
  }));
});

/* ---------- legal pages ---------- */
const legalPage = (title, body) => publicPage({ title: `${title} · Svastha One`, nav, body: html`<article class="prose"><h1 style="font-size:34px">${title}</h1><div class="callout" style="margin-top:14px">Working draft. This text has not been reviewed by a lawyer and must be before launch.</div>${body}</article>` });
router.get('/privacy', (req, res) => res.send(legalPage('Privacy notice', html`
  <h2>Who is responsible</h2><p>Each dental clinic decides why and how your information is used. Svastha One processes it on the clinic's behalf, only to run reminders, bookings and your patient records.</p>
  <h2>What we hold</h2><p>Your name, mobile number, language, appointments, treatment plan, prescriptions and reports your clinic shares, and a log of the messages we send you.</p>
  <h2>WhatsApp messages</h2><p>We message you only if you agreed. Messages are about your care: reminders, confirmations and follow-ups. Reply STOP at any time to stop them.</p>
  <h2>Your choices</h2><p>In the patient app you can see and download your data, withdraw WhatsApp consent and ask for your data to be deleted. Some records may have to be kept by the clinic for a period set by law.</p>
  <h2>Security</h2><p>Data is encrypted in transit, access is limited by role, and every view or change of a record is logged.</p>`)));
router.get('/terms', (req, res) => res.send(legalPage('Terms of service', html`
  <h2>The service</h2><p>Svastha One provides appointment, reminder, recall and records tools to dental clinics for a flat monthly fee. We take no commission on patients, bookings or leads.</p>
  <h2>Clinical responsibility</h2><p>Svastha One is software. It does not diagnose or treat. Post-op check-in replies are operational alerts for the clinic's team, not clinical monitoring. The clinic is responsible for its clinical decisions and for responding to alerts.</p>
  <h2>Content and advertising</h2><p>The compliance checks help clinics stay within the published guidelines. They are not legal advice and do not guarantee compliance. The clinic is responsible for what it publishes.</p>
  <h2>Data processing</h2><p>The clinic is the data fiduciary for its patients' data and Svastha One is its processor. A data processing agreement governs this relationship.</p>
  <h2>Liability</h2><p>Liability is limited as set out in the signed agreement.</p>`)));

router.get('/healthz', (req, res) => { db.get('SELECT 1'); res.json({ ok: true }); });

/* ---------- clinic public site ---------- */
const clinicBySlug = (req) => {
  const c = D.getClinicBySlug(req.params.slug);
  if (!c) throw new D.UserError('This clinic page does not exist.', 404);
  return c;
};
const siteOf = (clinicId) => {
  const s = db.get('SELECT * FROM sites WHERE clinic_id = ?', clinicId) || {};
  let services = []; try { services = JSON.parse(s.services_json || '[]'); } catch { /* none */ }
  return { ...s, services };
};
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hoursRows = (clinic) => { const h = D.clinicHours(clinic); return [1, 2, 3, 4, 5, 6, 0].map((d) => [DAY[d], h[d] ? `${h[d][0]} to ${h[d][1]}` : 'Closed']); };
const clinicNav = (c, site) => html`<header class="pub-head"><a href="/c/${c.slug}" style="font:700 22px var(--f-display);color:var(--ink);text-decoration:none">${c.name}</a><nav aria-label="Clinic"><a href="tel:${c.phone}">${c.phone}</a><a class="btn primary sm" href="/c/${c.slug}/book">Book an appointment</a></nav></header>`;

router.get('/c/:slug', (req, res) => {
  const c = clinicBySlug(req);
  const site = siteOf(c.id);
  const preview = req.staff?.clinic.id === c.id;
  if ((!site.published || c.plan === 'starter') && !preview) return res.redirect(`/c/${c.slug}/book`);
  const doctors = db.all(`SELECT u.name, m.council_reg, m.qualification FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.clinic_id = ? AND m.role IN ('owner','dentist') AND m.active = 1 AND m.qualification IS NOT NULL ORDER BY u.name`, c.id);
  const articles = db.all("SELECT slug, title FROM articles WHERE clinic_id = ? AND status = 'approved' ORDER BY approved_at DESC", c.id);
  const ld = { '@context': 'https://schema.org', '@type': 'Dentist', name: c.name, telephone: c.phone, address: { '@type': 'PostalAddress', streetAddress: c.address, addressLocality: c.city, addressCountry: 'IN' } };
  res.send(publicPage({
    title: `${c.name}${c.city ? `, ${c.city}` : ''}`, description: `${c.name} dental clinic${c.city ? ` in ${c.city}` : ''}. Dentists, services, fee ranges and timings.`,
    head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    nav: clinicNav(c, site),
    body: html`${preview && !site.published ? html`<div class="callout" style="margin-top:16px">Preview. This page is not public until you publish it in Website settings.</div>` : ''}
      <div class="hero" style="padding-bottom:0"><p class="label" style="margin-bottom:12px">${c.city || 'Dental clinic'}</p><h1>${c.name}</h1>${site.about ? html`<p class="lede">${site.about}</p>` : ''}
        <div class="cta"><a class="btn primary" href="/c/${c.slug}/book">Book an appointment</a><a class="btn" href="tel:${c.phone}">${icon('phone')} ${c.phone}</a></div></div>
      <section><h2>Our dentists</h2><div class="tablewrap"><table><thead><tr><th>Name</th><th>Qualification</th><th>State Dental Council registration</th></tr></thead><tbody>${doctors.map((d) => html`<tr><td><strong>${d.name}</strong></td><td>${d.qualification}</td><td class="mono">${d.council_reg || ''}</td></tr>`)}</tbody></table></div></section>
      ${site.services.length ? html`<section><h2>Services and fee ranges</h2><div class="tablewrap"><table><thead><tr><th>Service</th><th class="right">Fee range</th></tr></thead><tbody>${site.services.map((s) => html`<tr><td>${s.name}</td><td class="right fee">${s.fee_min != null && s.fee_max != null ? `${rupees(s.fee_min)} to ${rupees(s.fee_max)}` : ''}</td></tr>`)}</tbody></table></div><p class="small muted" style="margin-top:8px">Fees are ranges. The final fee depends on the dentist's examination and is confirmed before treatment.</p></section>` : ''}
      <section class="two-col"><div><h2 style="border:0;margin-bottom:8px">Find us</h2><p>${c.address || ''}</p>${site.google_maps_url ? html`<p style="margin-top:8px"><a href="${site.google_maps_url}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a></p>` : ''}</div>
        <div><h2 style="border:0;margin-bottom:8px">Timings</h2><dl class="kv">${hoursRows(c).map(([d, t]) => html`<dt>${d}</dt><dd class="mono">${t}</dd>`)}</dl></div></section>
      ${articles.length ? html`<section><h2>Oral health information</h2><ul class="list">${articles.map((a) => html`<li><a href="/c/${c.slug}/learn/${a.slug}">${a.title}</a></li>`)}</ul></section>` : ''}
      <footer class="pub-foot">Dentists listed above are registered with the State Dental Council under the numbers shown. · <a href="/privacy">Privacy</a></footer>`
  }));
});

router.get('/c/:slug/learn/:article', (req, res) => {
  const c = clinicBySlug(req);
  const a = db.get("SELECT * FROM articles WHERE clinic_id = ? AND slug = ? AND status = 'approved'", c.id, req.params.article);
  if (!a) throw new D.UserError('This article does not exist.', 404);
  const approver = db.get('SELECT u.name, m.qualification FROM users u JOIN memberships m ON m.user_id = u.id AND m.clinic_id = ? WHERE u.id = ?', c.id, a.approved_by);
  const blocks = a.body.split(/\n{2,}/).map((b) => (b.startsWith('## ') ? html`<h2>${b.slice(3)}</h2>` : html`<p>${b}</p>`));
  res.send(publicPage({
    title: `${a.title} · ${c.name}`, description: a.title,
    nav: html`<header class="pub-head"><a href="/c/${c.slug}" style="font:700 20px var(--f-display);color:var(--ink);text-decoration:none">${c.name}</a><nav><a href="/c/${c.slug}">Home</a></nav></header>`,
    body: html`<article class="prose" style="margin-top:32px"><h1 style="font-size:36px">${a.title}</h1>${blocks}<p class="small muted" style="margin-top:28px">General information, not advice for an individual. Reviewed by ${approver ? `${approver.name}, ${approver.qualification}` : 'the clinic\'s dentist'}.</p></article>`
  }));
});

/* ---------- online booking ---------- */
router.get('/c/:slug/book', (req, res) => {
  const c = clinicBySlug(req);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') && req.query.date >= localDate() && req.query.date <= addDaysDate(localDate(), 60) ? req.query.date : null;
  const slots = date ? D.availableSlots(c, date) : [];
  const days = Array.from({ length: 14 }, (_, i) => addDaysDate(localDate(), i)).filter((d) => D.clinicHours(c)[weekday(d)]);
  res.send(publicPage({
    title: `Book an appointment · ${c.name}`, description: `Book an appointment at ${c.name}.`,
    nav: html`<header class="pub-head"><a href="${c.plan !== 'starter' ? `/c/${c.slug}` : '#'}" style="font:700 20px var(--f-display);color:var(--ink);text-decoration:none">${c.name}</a><span class="small muted">${c.phone}</span></header>`,
    body: html`<div style="max-width:640px;margin:32px auto 0">${req.flash ? html`<div class="flash error" role="alert">${req.flash.msg}</div>` : ''}
      <h1 style="font-size:34px">Book an appointment</h1><p class="lede" style="font-size:16px">Pick a day and a time. It is free, and you will get a WhatsApp confirmation if you agree to messages below.</p>
      <section style="margin-top:24px"><h2 style="font-size:18px">1. Choose a day</h2><div class="slots" style="margin-top:10px">${days.map((d) => html`<a class="btn ${d === date ? 'primary' : ''}" href="/c/${c.slug}/book?date=${d}">${showLocalDate(d).replace(/, \d{4}$/, '').replace(/ \d{4}$/, '')}</a>`)}</div></section>
      ${date ? html`<form method="post" action="/c/${c.slug}/book" class="stack" style="margin-top:28px"><input type="hidden" name="date" value="${date}">
        <section><h2 style="font-size:18px">2. Choose a time on ${showLocalDate(date)}</h2>${slots.length ? html`<div class="slots" style="margin-top:10px" role="radiogroup" aria-label="Time">${slots.map((s, i) => html`<label><input type="radio" name="time" value="${s.label}" required ${i === 0 ? '' : ''}><span>${s.label}</span></label>`)}</div>` : html`<p class="muted" style="margin-top:8px">No free times on this day. Try another day.</p>`}</section>
        ${slots.length ? html`<section class="stack"><h2 style="font-size:18px">3. Your details</h2>
          <div class="field"><label for="name">Full name</label><input id="name" name="name" required autocomplete="name"></div>
          <div class="field"><label for="phone">Mobile number</label><input id="phone" name="phone" inputmode="tel" required autocomplete="tel" placeholder="98400 12345"></div>
          <div class="field"><label for="lang">Language for messages</label><select id="lang" name="lang">${Object.entries(LANGS).map(([k, v]) => html`<option value="${k}" ${k === c.default_lang ? raw('selected') : ''}>${v}</option>`)}</select></div>
          <div class="field"><label for="reason">Reason for visit <span class="opt">optional</span></label><input id="reason" name="reason" placeholder="Tooth pain, check-up, cleaning"></div>
          <div class="hide" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>
          <label class="check"><input type="checkbox" name="records" value="1" required> <span>${c.name} may keep my details and treatment records to care for me. <a href="/privacy" target="_blank">Privacy notice</a></span></label>
          <label class="check"><input type="checkbox" name="optin" value="1"> <span>Send me WhatsApp reminders and follow-ups about my care. I can reply STOP at any time.</span></label>
          <div><button class="btn primary" type="submit">Confirm appointment</button></div></section>` : ''}</form>` : ''}</div>`
  }));
});

router.post('/c/:slug/book', async (req, res) => {
  const c = clinicBySlug(req);
  const b = req.body;
  if (b.website) return res.redirect(`/c/${c.slug}`); // honeypot
  if (!rateLimit(`book:${req.ip}`, 8, 3600e3)) throw new D.UserError('Too many bookings from this connection. Please call the clinic.', 429);
  if (!b.records) throw new D.UserError('Please agree to the clinic keeping your records so we can book you.');
  const phone = normalizePhone(b.phone);
  if (!phone) throw new D.UserError('Enter a valid 10-digit mobile number.');
  const name = String(b.name || '').trim();
  let patient = db.get('SELECT * FROM patients WHERE clinic_id = ? AND phone = ? AND lower(name) = lower(?) AND deleted_at IS NULL', c.id, phone, name);
  if (!patient) patient = D.createPatient(c, { name, phone, lang: b.lang, optIn: b.optin === '1' }, { source: 'web_booking' });
  else if (b.optin === '1' && !patient.opt_in) D.setOptIn(c, patient, true, 'web_booking');
  patient = D.getPatient(c.id, patient.id);
  const appt = await D.bookAndConfirm(c, patient, { startsAt: localToIso(b.date, b.time), reason: String(b.reason || '').slice(0, 120) || null, source: 'web' }, {});
  res.redirect(`/c/${c.slug}/booked?t=${encodeURIComponent(appt.starts_at)}`);
});
router.get('/c/:slug/booked', (req, res) => {
  const c = clinicBySlug(req);
  const t = String(req.query.t || '');
  res.send(publicPage({
    title: `Booked · ${c.name}`,
    nav: html`<header class="pub-head"><span style="font:700 20px var(--f-display)">${c.name}</span></header>`,
    body: html`<div style="max-width:560px;margin:40px auto 0" class="stack"><h1 style="font-size:34px">You are booked.</h1>${Number.isNaN(new Date(t).getTime()) ? '' : html`<p class="big-time" style="font:600 26px var(--f-display)">${showDateTime(t)}</p>`}
      <p>${c.name}${c.address ? `, ${c.address}` : ''}</p><p class="muted">If you agreed to WhatsApp messages you will get a confirmation and a reminder. To see or change your visit, open <a href="/p">your patient app</a> and sign in with your mobile number.</p></div>`
  }));
});

/* ---------- WhatsApp inbound webhook ---------- */
router.get('/webhooks/whatsapp', (req, res) => {
  // Meta-style verification handshake
  if (req.query['hub.mode'] === 'subscribe' && safeEqual(String(req.query['hub.verify_token'] || ''), config.whatsapp.webhookSecret)) return res.type('text').send(String(req.query['hub.challenge'] || ''));
  res.sendStatus(403);
});
router.post('/webhooks/whatsapp', async (req, res) => {
  const given = req.get('x-webhook-secret') || req.query.secret || '';
  if (!safeEqual(String(given), config.whatsapp.webhookSecret)) return res.sendStatus(401);
  const items = [];
  const b = req.body || {};
  if (b.from && (b.text || b.body)) items.push({ from: b.from, text: typeof b.text === 'object' ? b.text.body : (b.text ?? b.body) });
  for (const e of b.entry || []) for (const ch of e.changes || []) for (const m of ch.value?.messages || []) if (m.text?.body) items.push({ from: m.from, text: m.text.body });
  const results = [];
  for (const it of items) results.push(await D.handleInbound(it.from, it.text).catch((e) => ({ handled: false, reason: 'error', error: e.message })));
  res.json({ received: items.length, results: results.map((r) => ({ handled: r.handled, action: r.action })) });
});

/* ---------- secure file links ---------- */
router.get('/files/:id', (req, res) => {
  const d = db.get('SELECT * FROM documents WHERE id = ?', req.params.id);
  if (!d || !d.path || !verifyFileLink(d.id, req.query.exp, req.query.sig)) return res.status(404).type('text').send('This link has expired or is not valid.');
  const file = path.join(config.filesDir, d.path);
  if (!file.startsWith(config.filesDir) || !fs.existsSync(file)) return res.status(404).type('text').send('File not found.');
  audit({ clinicId: d.clinic_id, actorType: 'link', action: 'document.view', entity: 'document', entityId: d.id });
  res.set({ 'Content-Type': d.mime || 'application/octet-stream', 'Content-Disposition': `inline; filename="${d.title.replace(/[^\w.-]+/g, '_')}"`, 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox", 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
});
