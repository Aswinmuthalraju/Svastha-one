import { Router } from 'express';
import { html } from '../lib/html.js';
import * as db from '../db.js';
import * as D from '../domain.js';
import { guard } from '../middleware.js';
import { staffPage, pageHead, empty, chip, icon } from '../views/layout.js';
import { confirmForm } from '../views/components.js';
import { kpiStrip } from '../views/bento.js';
import { id } from '../lib/ids.js';
import { nowIso, localDate, addDaysDate, showLocalDate } from '../lib/dates.js';
import { audit } from '../lib/audit.js';

export const router = Router();

const CATEGORIES = [
  ['chair', 'Dental chair'],
  ['sterilization', 'Sterilization'],
  ['imaging', 'Imaging / X-ray'],
  ['handpiece', 'Handpiece / Motor'],
  ['compressor', 'Compressor / Suction'],
  ['other', 'Other']
];
const CAT_LABEL = Object.fromEntries(CATEGORIES);
const STATUS_META = {
  working: ['Working', 'ok'],
  needs_service: ['Needs service', 'warn'],
  out_of_order: ['Out of order', 'alert']
};
const VALID_CATS = new Set(CATEGORIES.map(([k]) => k));
const VALID_STATUS = new Set(['working', 'needs_service', 'out_of_order']);
const cleanDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : null);
const trimOrNull = (v, max = 240) => {
  const s = String(v || '').trim();
  return s ? s.slice(0, max) : null;
};

router.get('/equipment', guard('equipment'), (req, res) => {
  const { clinic, can } = req.staff;
  const t = req.t;
  const today = localDate();
  const soon = addDaysDate(today, 7);
  const all = db.all(
    `SELECT e.*, u.name AS updated_by_name
     FROM equipment e LEFT JOIN users u ON u.id = e.updated_by
     WHERE e.clinic_id = ?
     ORDER BY CASE e.status WHEN 'out_of_order' THEN 0 WHEN 'needs_service' THEN 1 ELSE 2 END,
       COALESCE(e.next_service_due, '9999-12-31'), e.name`,
    clinic.id
  );

  const isDue = (e) => !!e.next_service_due && e.next_service_due <= soon;
  const isOverdue = (e) => !!e.next_service_due && e.next_service_due < today;
  const needsAttention = (e) => e.status !== 'working' || isDue(e);

  const filter = ['all', 'attention', 'out_of_order', 'service_due', 'working'].includes(req.query.filter)
    ? req.query.filter : 'all';
  const rows = all.filter((e) => {
    if (filter === 'attention') return needsAttention(e);
    if (filter === 'out_of_order') return e.status === 'out_of_order';
    if (filter === 'service_due') return isDue(e);
    if (filter === 'working') return e.status === 'working';
    return true;
  });

  const workingN = all.filter((e) => e.status === 'working').length;
  const attentionN = all.filter((e) => e.status !== 'working').length;
  const dueN = all.filter(isDue).length;
  const manage = can('equipment_manage');

  const kpis = [
    { label: t('Total equipment'), value: all.length, delta: `${workingN} ${t('Working').toLowerCase()}`, deltaKind: 'good', barLabel: 'Operational', barPct: all.length ? Math.round((workingN / all.length) * 100) : 100, barColor: 'mint' },
    { label: t('Working'), value: workingN, delta: all.length ? `${Math.round((workingN / all.length) * 100)}% ready` : 'No items', deltaKind: 'good', barLabel: 'Ready for care', barPct: all.length ? Math.round((workingN / all.length) * 100) : 100, barColor: 'lime' },
    { label: t('Needs attention'), value: attentionN, delta: attentionN ? `${all.filter((e) => e.status === 'out_of_order').length} out of order` : 'All clear', deltaKind: attentionN ? 'bad' : 'good', barLabel: 'Issues flagged', barPct: all.length ? Math.round((attentionN / all.length) * 100) : 0, barColor: 'coral', href: '/app/equipment?filter=attention' },
    { label: t('Service due'), value: dueN, delta: dueN ? 'Due within 7 days' : 'On schedule', deltaKind: dueN ? 'bad' : 'good', barLabel: 'AMC / calibration', barPct: all.length ? Math.round((dueN / all.length) * 100) : 0, barColor: 'sky', href: '/app/equipment?filter=service_due' }
  ];

  const filters = [
    ['all', `${t('All')} (${all.length})`],
    ['attention', `${t('Needs attention')} (${all.filter(needsAttention).length})`],
    ['out_of_order', `${t('Out of order')} (${all.filter((e) => e.status === 'out_of_order').length})`],
    ['service_due', `${t('Service due')} (${dueN})`],
    ['working', `${t('Working')} (${workingN})`]
  ];

  res.send(staffPage(req, {
    title: t('Equipment'),
    body: html`${pageHead(t('Equipment'), 'Track chair, sterilization, and imaging condition, service dates, and vendor contacts.')}
      ${kpiStrip(kpis)}
      <div class="b-filter-row" role="group" aria-label="Filter equipment" style="margin-bottom:16px">
        ${filters.map(([k, lbl]) => html`<a class="b-filter-pill ${filter === k ? 'active' : ''}" href="/app/equipment?filter=${k}">${lbl}</a>`)}
      </div>

      ${rows.length ? html`<div class="stack" style="margin-bottom:24px">${rows.map((e) => {
        const [stLabel, stKind] = STATUS_META[e.status] || ['Working', 'ok'];
        return html`<article class="panel stack">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <div>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <strong style="font-size:1.02rem">${e.name}</strong>
                ${chip(t(stLabel), stKind)}
                ${chip(t(CAT_LABEL[e.category] || e.category))}
                ${e.location ? html`<span class="small muted">${e.location}</span>` : ''}
              </div>
              <div class="small muted" style="margin-top:6px">
                ${e.last_serviced_on ? `${t('Last serviced')}: ${showLocalDate(e.last_serviced_on)}` : `${t('Last serviced')}: —`}
                ${e.next_service_due ? html` · ${t('Next service due')}: <strong>${showLocalDate(e.next_service_due)}</strong> ${isOverdue(e) ? chip(t('Overdue'), 'alert') : isDue(e) ? chip(t('Due soon'), 'warn') : ''}` : ''}
              </div>
              ${e.note ? html`<p class="small" style="margin:6px 0 0">${e.note}</p>` : ''}
              ${e.vendor_name || e.vendor_phone ? html`<div class="small muted" style="margin-top:6px">${t('Vendor')}: ${e.vendor_name || 'Technician'}${e.vendor_phone ? ` · ${e.vendor_phone}` : ''}</div>` : ''}
            </div>
            <div class="row" style="flex-wrap:wrap;gap:8px">
              ${e.vendor_phone ? html`<a class="btn sm" href="tel:${e.vendor_phone}">${icon('phone')} ${t('Call vendor')}</a>` : ''}
              ${manage && (e.status !== 'working' || isDue(e)) ? html`<form method="post" action="/app/equipment/${e.id}/service" class="inline-form">
                <button class="btn sm primary" type="submit">${t('Log service')}</button>
              </form>` : ''}
              ${can('delete') ? confirmForm(`/app/equipment/${e.id}/delete`, t('Delete'), `Remove ${e.name} from equipment list?`, 'danger sm') : ''}
            </div>
          </div>

          <div class="row" style="flex-wrap:wrap;gap:10px;border-top:1px solid rgba(17,20,19,0.06);padding-top:10px">
            <details style="flex:1;min-width:240px">
              <summary class="btn sm quiet" style="display:inline-flex">${t('Flag issue')}</summary>
              <form method="post" action="/app/equipment/${e.id}/flag" class="row" style="margin-top:10px;flex-wrap:wrap;gap:8px">
                <select name="status" aria-label="Condition">
                  <option value="needs_service" ${e.status === 'needs_service' ? 'selected' : ''}>${t('Needs service')}</option>
                  <option value="out_of_order" ${e.status === 'out_of_order' ? 'selected' : ''}>${t('Out of order')}</option>
                </select>
                <input name="note" value="${e.note || ''}" placeholder="Short note (e.g. Foot pedal sticking)" style="flex:1;min-width:180px" required>
                <button class="btn sm primary" type="submit">${t('Save')}</button>
              </form>
            </details>
            ${manage ? html`<details style="flex:1;min-width:240px">
              <summary class="btn sm quiet" style="display:inline-flex">${t('Edit')}</summary>
              <form method="post" action="/app/equipment/${e.id}/update" class="stack" style="margin-top:10px">
                <div class="form-grid">
                  <div class="field"><label>Name</label><input name="name" value="${e.name}" required></div>
                  <div class="field"><label>Category</label><select name="category">${CATEGORIES.map(([k, lbl]) => html`<option value="${k}" ${e.category === k ? 'selected' : ''}>${t(lbl)}</option>`)}</select></div>
                  <div class="field"><label>Room / Location</label><input name="location" value="${e.location || ''}" placeholder="Operatory 1"></div>
                  <div class="field"><label>Condition</label><select name="status">${Object.entries(STATUS_META).map(([k, [lbl]]) => html`<option value="${k}" ${e.status === k ? 'selected' : ''}>${t(lbl)}</option>`)}</select></div>
                  <div class="field"><label>${t('Last serviced')}</label><input type="date" name="last_serviced_on" value="${e.last_serviced_on || ''}"></div>
                  <div class="field"><label>${t('Next service due')}</label><input type="date" name="next_service_due" value="${e.next_service_due || ''}"></div>
                  <div class="field"><label>Vendor / Technician</label><input name="vendor_name" value="${e.vendor_name || ''}" placeholder="Ramesh Dental Service"></div>
                  <div class="field"><label>Vendor phone</label><input name="vendor_phone" value="${e.vendor_phone || ''}" placeholder="+919840012345"></div>
                </div>
                <div class="field"><label>Note</label><input name="note" value="${e.note || ''}"></div>
                <div><button class="btn sm primary" type="submit">${t('Save')}</button></div>
              </form>
            </details>` : ''}
          </div>
        </article>`;
      })}</div>` : empty(t('No equipment matches'), manage ? 'Add your chairs, autoclave, imaging, and compressor below.' : 'No items in this view.')}

      ${manage ? html`<section class="section" id="add-equipment">
        <header><h2>${t('Add equipment')}</h2></header>
        <form method="post" action="/app/equipment" class="panel stack">
          <div class="form-grid">
            <div class="field"><label for="eq-name">Name</label><input id="eq-name" name="name" placeholder="Dental Chair 1" required></div>
            <div class="field"><label for="eq-cat">Category</label><select id="eq-cat" name="category">${CATEGORIES.map(([k, lbl]) => html`<option value="${k}">${t(lbl)}</option>`)}</select></div>
            <div class="field"><label for="eq-loc">Room / Location</label><input id="eq-loc" name="location" placeholder="Operatory 1"></div>
            <div class="field"><label for="eq-st">Condition</label><select id="eq-st" name="status">${Object.entries(STATUS_META).map(([k, [lbl]]) => html`<option value="${k}">${t(lbl)}</option>`)}</select></div>
            <div class="field"><label for="eq-last">${t('Last serviced')}</label><input id="eq-last" type="date" name="last_serviced_on"></div>
            <div class="field"><label for="eq-due">${t('Next service due')}</label><input id="eq-due" type="date" name="next_service_due"></div>
            <div class="field"><label for="eq-vn">Vendor / Technician</label><input id="eq-vn" name="vendor_name" placeholder="Ramesh Dental Service"></div>
            <div class="field"><label for="eq-vp">Vendor phone</label><input id="eq-vp" name="vendor_phone" placeholder="+919840012345"></div>
          </div>
          <div class="field"><label for="eq-note">Note <span class="opt">optional</span></label><input id="eq-note" name="note" placeholder="AMC valid till Dec, spore test monthly"></div>
          <div><button class="btn primary" type="submit">${t('Add equipment')}</button></div>
        </form>
      </section>` : ''}`
  }));
});

router.post('/equipment', guard('equipment_manage'), (req, res) => {
  const { clinic, user } = req.staff;
  const name = trimOrNull(req.body.name, 120);
  if (!name) throw new D.UserError('Enter the equipment name.');
  const category = VALID_CATS.has(req.body.category) ? req.body.category : 'other';
  const status = VALID_STATUS.has(req.body.status) ? req.body.status : 'working';
  const eid = id('eq_');
  const now = nowIso();
  db.run(
    `INSERT INTO equipment (id, clinic_id, name, category, location, status, last_serviced_on, next_service_due, vendor_name, vendor_phone, note, updated_by, updated_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    eid, clinic.id, name, category, trimOrNull(req.body.location, 80), status,
    cleanDate(req.body.last_serviced_on), cleanDate(req.body.next_service_due),
    trimOrNull(req.body.vendor_name, 100), trimOrNull(req.body.vendor_phone, 30),
    trimOrNull(req.body.note, 240), user.id, now, now
  );
  audit({ clinicId: clinic.id, actorType: 'staff', actorId: user.id, action: 'equipment.create', entity: 'equipment', entityId: eid, meta: { name, status } });
  res.flash('Equipment added.');
  res.redirect('/app/equipment');
});

router.post('/equipment/:id/flag', guard('equipment'), (req, res) => {
  const { clinic, user } = req.staff;
  const eq = db.get('SELECT * FROM equipment WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!eq) throw new D.UserError('Equipment item not found.', 404);
  const status = ['needs_service', 'out_of_order'].includes(req.body.status) ? req.body.status : 'needs_service';
  const note = trimOrNull(req.body.note, 240);
  if (!note) throw new D.UserError('Add a short note describing the issue.');
  db.run('UPDATE equipment SET status = ?, note = ?, updated_by = ?, updated_at = ? WHERE id = ? AND clinic_id = ?',
    status, note, user.id, nowIso(), eq.id, clinic.id);
  audit({ clinicId: clinic.id, actorType: 'staff', actorId: user.id, action: 'equipment.flag', entity: 'equipment', entityId: eq.id, meta: { status, note } });
  res.flash(`${eq.name} flagged.`);
  res.redirect('/app/equipment');
});

router.post('/equipment/:id/service', guard('equipment_manage'), (req, res) => {
  const { clinic, user } = req.staff;
  const eq = db.get('SELECT * FROM equipment WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!eq) throw new D.UserError('Equipment item not found.', 404);
  const today = localDate();
  const nextDue = cleanDate(req.body.next_service_due) || addDaysDate(today, 90);
  db.run("UPDATE equipment SET status = 'working', last_serviced_on = ?, next_service_due = ?, note = NULL, updated_by = ?, updated_at = ? WHERE id = ? AND clinic_id = ?",
    today, nextDue, user.id, nowIso(), eq.id, clinic.id);
  audit({ clinicId: clinic.id, actorType: 'staff', actorId: user.id, action: 'equipment.service', entity: 'equipment', entityId: eq.id, meta: { last_serviced_on: today, next_service_due: nextDue } });
  res.flash(`${eq.name} marked working and service logged.`);
  res.redirect('/app/equipment');
});

router.post('/equipment/:id/update', guard('equipment_manage'), (req, res) => {
  const { clinic, user } = req.staff;
  const eq = db.get('SELECT * FROM equipment WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!eq) throw new D.UserError('Equipment item not found.', 404);
  const name = trimOrNull(req.body.name, 120);
  if (!name) throw new D.UserError('Enter the equipment name.');
  const category = VALID_CATS.has(req.body.category) ? req.body.category : eq.category;
  const status = VALID_STATUS.has(req.body.status) ? req.body.status : eq.status;
  db.run(
    `UPDATE equipment SET name = ?, category = ?, location = ?, status = ?, last_serviced_on = ?, next_service_due = ?, vendor_name = ?, vendor_phone = ?, note = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND clinic_id = ?`,
    name, category, trimOrNull(req.body.location, 80), status,
    cleanDate(req.body.last_serviced_on), cleanDate(req.body.next_service_due),
    trimOrNull(req.body.vendor_name, 100), trimOrNull(req.body.vendor_phone, 30),
    trimOrNull(req.body.note, 240), user.id, nowIso(), eq.id, clinic.id
  );
  audit({ clinicId: clinic.id, actorType: 'staff', actorId: user.id, action: 'equipment.update', entity: 'equipment', entityId: eq.id, meta: { name, status } });
  res.flash(`${name} updated.`);
  res.redirect('/app/equipment');
});

router.post('/equipment/:id/delete', guard('delete'), (req, res) => {
  const { clinic, user } = req.staff;
  const eq = db.get('SELECT * FROM equipment WHERE id = ? AND clinic_id = ?', req.params.id, clinic.id);
  if (!eq) throw new D.UserError('Equipment item not found.', 404);
  db.run('DELETE FROM equipment WHERE id = ? AND clinic_id = ?', eq.id, clinic.id);
  audit({ clinicId: clinic.id, actorType: 'staff', actorId: user.id, action: 'equipment.delete', entity: 'equipment', entityId: eq.id, meta: { name: eq.name } });
  res.flash(`${eq.name} removed.`);
  res.redirect('/app/equipment');
});
