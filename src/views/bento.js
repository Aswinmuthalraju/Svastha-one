/** DentRa-inspired Bento dashboard widgets: KPI strip, interactive dot-grid calendar, SVG spline chart, stacked insights. */
import { html, raw } from '../lib/html.js';
import * as db from '../db.js';
import { localDate, addDaysDate, localToIso } from '../lib/dates.js';

export function kpiItem({ label, value, delta = '', deltaKind = '', barLabel = '', barPct = 0, barColor = 'mint', href = '' }) {
  const pct = Math.max(4, Math.min(100, Math.round(barPct || 0)));
  const head = href ? html`<a class="b-kpi-link" href="${href}">${label}</a>` : label;
  return html`<div class="b-kpi">
    <div class="b-kpi-top"><b class="b-kpi-val">${value}</b><span class="b-kpi-label">${head}</span>${delta ? html`<span class="b-delta ${deltaKind}">${delta}</span>` : ''}</div>
    ${barLabel ? html`<div class="b-kpi-meta"><span>${barLabel}</span><span class="mono num">${Math.round(barPct)}%</span></div>` : ''}
    <div class="b-bar"><i class="fill-${barColor}" style="width:${pct}%"></i></div>
  </div>`;
}

export function kpiStrip(items) {
  return html`<section class="b-kpi-strip" aria-label="Key metrics">${items.map(kpiItem)}</section>`;
}

export function calendarCard(clinicId) {
  const today = localDate();
  const [y, m] = today.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startOffset = (first.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const monthName = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const from = localToIso(`${y}-${String(m).padStart(2, '0')}-01`, '00:00');
  const nextM = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const to = localToIso(nextM, '00:00');
  const rows = db.all("SELECT substr(starts_at,1,10) AS d, status, COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND starts_at < ? GROUP BY d, status", clinicId, from, to);
  const byDay = new Map();
  for (const r of rows) {
    if (!byDay.has(r.d)) byDay.set(r.d, { total: 0, done: 0, no_show: 0, cancelled: 0, booked: 0 });
    const o = byDay.get(r.d);
    o.total += r.n;
    if (r.status === 'done') o.done += r.n;
    else if (r.status === 'no_show') o.no_show += r.n;
    else if (r.status === 'cancelled') o.cancelled += r.n;
    else o.booked += r.n;
  }

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(html`<span class="b-cal-empty" aria-hidden="true"></span>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const info = byDay.get(iso) || { total: 0, done: 0, no_show: 0, cancelled: 0, booked: 0 };
    const isToday = iso === today;
    const isPast = iso < today;
    const label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    cells.push(html`<button type="button" class="b-cal-dot ${isToday ? 'today' : ''} ${info.total ? 'has' : ''}" data-cal-day="${iso}" data-cal-label="${label}" data-cal-total="${info.total}" data-cal-done="${info.done}" data-cal-booked="${info.booked}" data-cal-noshow="${info.no_show}" title="${label}: ${info.total} appointments">
      ${isPast && !isToday && info.done ? raw('✓') : d}
    </button>`);
  }

  return html`<section class="b-card b-cal-card" data-calendar>
    <div class="b-card-head"><div><h3>Appointments Calendar</h3><p class="small muted">Working days · ${monthName}</p></div><a class="b-pill-link" href="/app/appointments">Open ↗</a></div>
    <div class="b-cal-weekdays"><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span></div>
    <div class="b-cal-grid">${cells}</div>
    <div class="b-cal-popover" data-cal-popover hidden>
      <div class="row between"><strong data-cal-p-title></strong><button type="button" class="b-pop-x" data-cal-close aria-label="Close">×</button></div>
      <div class="b-cal-p-main"><span data-cal-p-total></span></div>
      <div class="b-cal-p-rows">
        <div><span class="dot ok"></span>Completed <strong data-cal-p-done>0</strong></div>
        <div><span class="dot accent"></span>Booked / Active <strong data-cal-p-booked>0</strong></div>
        <div><span class="dot alert"></span>No-show <strong data-cal-p-noshow>0</strong></div>
      </div>
    </div>
  </section>`;
}

/** Smooth SVG spline chart for last 7 days of visits vs completed vs no-shows. */
export function splineChartCard(clinicId, { title = 'Clinic Performance', sub = 'Last 7 days · completed vs booked' } = {}) {
  const today = localDate();
  const days = Array.from({ length: 7 }, (_, i) => addDaysDate(today, i - 6));
  const from = localToIso(days[0], '00:00');
  const to = localToIso(addDaysDate(today, 1), '00:00');
  const rows = db.all("SELECT substr(starts_at,1,10) AS d, status, COUNT(*) AS n FROM appointments WHERE clinic_id = ? AND starts_at >= ? AND starts_at < ? GROUP BY d, status", clinicId, from, to);

  const map = Object.fromEntries(days.map((d) => [d, { total: 0, done: 0, miss: 0 }]));
  for (const r of rows) {
    if (!map[r.d]) continue;
    if (r.status !== 'cancelled') map[r.d].total += r.n;
    if (r.status === 'done') map[r.d].done += r.n;
    if (r.status === 'no_show') map[r.d].miss += r.n;
  }

  const W = 520, H = 200, PX = 24, PY = 20;
  const maxY = Math.max(4, ...days.map((d) => map[d].total));
  const xAt = (i) => PX + (i * (W - PX * 2)) / 6;
  const yAt = (v) => H - PY - (v / maxY) * (H - PY * 2);

  const pathFor = (vals) => {
    const pts = vals.map((v, i) => [xAt(i), yAt(v)]);
    return pts.reduce((acc, [x, y], i, a) => {
      if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = a[i - 1];
      const cx = ((px + x) / 2).toFixed(1);
      return `${acc} C ${cx} ${py.toFixed(1)}, ${cx} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
  };

  const totalVals = days.map((d) => map[d].total);
  const doneVals = days.map((d) => map[d].done);
  const missVals = days.map((d) => map[d].miss);
  const labels = days.map((d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }));
  const totalDone = doneVals.reduce((a, b) => a + b, 0);
  const totalAll = totalVals.reduce((a, b) => a + b, 0);
  const rate = totalAll ? Math.round((totalDone / totalAll) * 100) : 100;

  return html`<section class="b-card b-chart-card" data-spline-chart>
    <div class="b-card-head"><div><h3>${title}</h3><p class="small muted">${sub}</p></div><a class="b-pill-link" href="/app/reports">Reports ↗</a></div>
    <div class="b-chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" class="b-svg" role="img" aria-label="${title}">
        <defs>
          <pattern id="sv-hatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(17,20,19,0.06)" stroke-width="2" />
          </pattern>
        </defs>
        <rect x="${xAt(1).toFixed(1)}" y="${PY}" width="${(xAt(2) - xAt(1)).toFixed(1)}" height="${H - PY * 2}" fill="url(#sv-hatch)" rx="6" />
        <rect x="${xAt(4).toFixed(1)}" y="${PY}" width="${(xAt(5) - xAt(4)).toFixed(1)}" height="${H - PY * 2}" fill="url(#sv-hatch)" rx="6" />
        <line x1="${PX}" y1="${H - PY}" x2="${W - PX}" y2="${H - PY}" stroke="rgba(17,20,19,0.08)" />
        <path d="${pathFor(totalVals)}" fill="none" stroke="#111413" stroke-width="2.2" stroke-linecap="round" />
        <path d="${pathFor(doneVals)}" fill="none" stroke="#1EC98B" stroke-width="2.6" stroke-linecap="round" />
        <path d="${pathFor(missVals)}" fill="none" stroke="#D4E82C" stroke-width="2.2" stroke-linecap="round" />
        ${days.map((d, i) => html`<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(doneVals[i]).toFixed(1)}" r="4.5" fill="#1EC98B" stroke="#fff" stroke-width="2" class="b-pt" data-pt-label="${labels[i]}" data-pt-done="${doneVals[i]}" data-pt-total="${totalVals[i]}" />`)}
      </svg>
      <div class="b-chart-tip" data-chart-tip>
        <strong>${rate}%</strong>
        <span>${totalDone} of ${totalAll} completed</span>
      </div>
      <div class="b-chart-x">${labels.map((l) => html`<span>${l}</span>`)}</div>
    </div>
  </section>`;
}

export function stackedInsightsCard({ avgVisits, conversionPct, activeTreatments, unscheduled }) {
  return html`<section class="b-card b-insights-card">
    <div class="b-card-head"><div><h3>Reports &amp; Insights</h3><p class="small muted">Clinic snapshot</p></div><a class="b-pill-link" href="/app/reports">Open ↗</a></div>
    <div class="b-stack-cards">
      <div class="b-stack-layer back"><span>Avg. weekly visits</span><strong class="mono">${avgVisits}</strong></div>
      <div class="b-stack-layer mid"><span>Completion rate</span><strong class="mono">${conversionPct}%</strong></div>
      <a class="b-stack-layer front" href="/app/treatments${unscheduled ? '?filter=unscheduled' : ''}">
        <div><strong>Patient overview</strong><small>${activeTreatments} active treatments · ${unscheduled ? `${unscheduled} need a date` : 'all scheduled'}</small></div>
        <span class="b-pill-link">→</span>
      </a>
    </div>
  </section>`;
}
