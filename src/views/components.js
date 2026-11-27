import { html, raw } from '../lib/html.js';
import { localDate, showTime } from '../lib/dates.js';

/** Date input plus a time list that app.js fills with the clinic's free slots for that day. */
export function slotPicker({ date = 'date', time = 'time', dentist = '', required = true, label = 'Date' } = {}) {
  return html`<div class="form-grid" data-slot-picker data-dentist="${dentist}">
    <div class="field"><label for="${date}-${time}">${label}</label><input id="${date}-${time}" type="date" name="${date}" min="${localDate()}" ${required ? raw('required') : ''}></div>
    <div class="field"><label for="${time}-${date}">Time</label><select id="${time}-${date}" name="${time}" ${required ? raw('required') : ''} disabled><option value="">Pick a date first</option></select></div>
  </div>`;
}

export const patientSelect = (patients, name = 'patientId', selected = '') => html`
  <select id="${name}" name="${name}" required><option value="">Choose a patient</option>
  ${patients.map((p) => html`<option value="${p.id}" ${p.id === selected ? raw('selected') : ''}>${p.name} · ${p.phone}</option>`)}</select>`;

export const apptTime = (a) => `${showTime(a.starts_at)}`;

export const hiddenAdvance = (id, status, label, cls = '') => html`<form method="post" action="/app/appointments/${id}/advance" class="inline-form"><input type="hidden" name="status" value="${status}"><button class="btn sm ${cls}" type="submit">${label}</button></form>`;

export const confirmForm = (action, label, message, cls = 'danger sm', fields = {}) => html`<form method="post" action="${action}" class="inline-form" data-confirm="${message}">${Object.entries(fields).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}<button class="btn ${cls}" type="submit">${label}</button></form>`;
