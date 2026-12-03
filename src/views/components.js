import { html, raw } from '../lib/html.js';
import { localDate, showTime } from '../lib/dates.js';

/** Date input plus a time list that app.js fills with the clinic's free slots for that day. */
export function slotPicker({ date = 'date', time = 'time', dentist = '', required = true, label = 'Date', idSuffix = '', t = (x) => x } = {}) {
  return html`<div class="form-grid" data-slot-picker data-dentist="${dentist}">
    <div class="field"><label for="${date}-${time}${idSuffix}">${t(label)}</label><input id="${date}-${time}${idSuffix}" type="date" name="${date}" min="${localDate()}" ${required ? raw('required') : ''}></div>
    <div class="field"><label for="${time}-${date}${idSuffix}">${t('Time')}</label><select id="${time}-${date}${idSuffix}" name="${time}" ${required ? raw('required') : ''} disabled><option value="">${t('Pick a date first')}</option></select></div>
  </div>`;
}

export const patientSelect = (patients, name = 'patientId', selected = '', t = (x) => x) => html`
  <select id="${name}" name="${name}" required><option value="">${t('Choose a patient')}</option>
  ${patients.map((p) => html`<option value="${p.id}" ${p.id === selected ? raw('selected') : ''}>${p.name} · ${p.phone}</option>`)}</select>`;

export const apptTime = (a) => `${showTime(a.starts_at)}`;

export const hiddenAdvance = (id, status, label, cls = '') => html`<form method="post" action="/app/appointments/${id}/advance" class="inline-form"><input type="hidden" name="status" value="${status}"><button class="btn sm ${cls}" type="submit">${label}</button></form>`;

/** Admin-only deletion: a reason is required and logged. Renders nothing for anyone else. */
export const deleteControl = (req, type, id, what = 'this record') => {
  const t = req.t || ((x) => x);
  return req.staff.can('delete')
    ? html`<details class="del"><summary class="btn sm danger">${t('Delete')}</summary><form method="post" action="/app/delete/${type}/${id}" class="panel stack" data-confirm="Permanently delete ${what}? This cannot be undone."><div class="field"><label for="why-${id}">${t('Reason for deleting')}</label><input id="why-${id}" name="reason" required minlength="5" maxlength="300" placeholder="Duplicate test entry"></div><button class="btn sm danger" type="submit">${t('Delete permanently')}</button></form></details>` : '';
};

export const noShowForm = (apptId, reasons, t = (x) => x) => html`<details class="noshow"><summary class="btn sm quiet">${t('No-show')}</summary><form method="post" action="/app/appointments/${apptId}/advance" class="panel stack"><input type="hidden" name="status" value="no_show"><div class="field"><label for="ns-${apptId}">${t('Reason')} <span class="opt">optional</span></label><select id="ns-${apptId}" name="reason">${reasons.map((r, i) => html`<option value="${i ? r : ''}">${r}</option>`)}</select></div><button class="btn sm" type="submit">${t('Record no-show')}</button></form></details>`;

export const confirmForm = (action, label, message, cls = 'danger sm', fields = {}) => html`<form method="post" action="${action}" class="inline-form" data-confirm="${message}">${Object.entries(fields).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}<button class="btn ${cls}" type="submit">${label}</button></form>`;
