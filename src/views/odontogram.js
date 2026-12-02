import { html, raw } from '../lib/html.js';
import * as Teeth from '../services/teeth.js';

/**
 * Shared 3D + 2D Odontogram component for both Dentist and Patient views.
 * - Dentist view: missing teeth shown as ghost outline in 3D, all teeth interactive, edit links.
 * - Patient view: missing teeth hidden in 3D, read-only, shows dentist-approved plain-language notes.
 */
export function odontogramWidget({ payload, picked = null, baseUrl = '', forPatient = false, t = (x) => x }) {
  const { dentition, arches, teeth } = payload;
  const byCode = new Map(teeth.map((x) => [x.code, x]));
  const extras = teeth.filter((x) => x.isExtra);
  const localizedPayload = { ...payload, teeth: teeth.map((x) => ({ ...x, label: t(x.label) })) };
  const jsonSafe = JSON.stringify(localizedPayload).replace(/</g, '\\u003c');

  const renderTooth2d = (code) => {
    const tooth = byCode.get(code) || { code, condition: 'healthy', label: 'Healthy', mark: '' };
    const isHiddenPatient = forPatient && (tooth.condition === 'missing' || tooth.condition === 'extracted');
    if (isHiddenPatient) {
      return html`<span class="tooth c-hidden" aria-hidden="true"><span class="code">${code}</span><span class="mark"></span></span>`;
    }
    const cls = `tooth c-${tooth.condition} ${picked === code ? 'picked' : ''}`;
    const label = `${t('Tooth')} ${code}: ${t(tooth.label)}`;
    if (forPatient || !baseUrl) {
      return html`<span class="${cls}" data-code="${code}" title="${label}"><span class="code">${code}</span><span class="mark">${tooth.mark}</span></span>`;
    }
    return html`<a class="${cls}" data-code="${code}" href="${baseUrl}&tooth=${encodeURIComponent(code)}#tooth" aria-label="${label}"><span class="code">${code}</span><span class="mark">${tooth.mark}</span></a>`;
  };

  return html`<div class="panel odontogram" data-odontogram-3d data-selected="${picked || ''}" ${baseUrl && !forPatient ? html`data-edit-base="${baseUrl}"` : ''}>
    <script type="application/json" data-odo-data>${raw(jsonSafe)}</script>
    <div class="odo-toolbar row between">
      <div class="row" role="group" aria-label="3D camera views">
        <button type="button" class="btn sm quiet is-active" data-odo-view="front" aria-pressed="true">${t('Front')}</button>
        <button type="button" class="btn sm quiet" data-odo-view="upper" aria-pressed="false">${t('Upper')}</button>
        <button type="button" class="btn sm quiet" data-odo-view="lower" aria-pressed="false">${t('Lower')}</button>
        <button type="button" class="btn sm quiet" data-odo-view="left" aria-pressed="false">${t('Left')}</button>
        <button type="button" class="btn sm quiet" data-odo-view="right" aria-pressed="false">${t('Right')}</button>
      </div>
      <div class="row" style="gap:8px">
        <button type="button" class="btn sm quiet" data-odo-gums aria-pressed="true">${t('Hide gums')}</button>
        <button type="button" class="btn sm" data-odo-toggle aria-pressed="false">${t('Show 2D chart')}</button>
      </div>
    </div>

    <div class="odo-stage" data-odo-stage>
      <canvas class="odo-canvas" data-odo-canvas tabindex="0" aria-label="Interactive 3D dental model (${dentition}). Drag or use arrow keys to rotate, scroll to zoom, tap a tooth to inspect."></canvas>
      <div class="odo-hint small muted" data-odo-hint>${t('Drag to rotate · Scroll or pinch to zoom · Tap a tooth to inspect')}</div>
    </div>

    <div class="odo-info callout info" data-odo-info hidden aria-live="polite"></div>

    <div class="arch-scroll" data-odo-fallback style="margin-top:12px">
      ${arches.map((row, i) => html`<div class="arch ${i ? 'lower' : 'upper'}" style="grid-template-columns:repeat(${row.length}, minmax(34px, 1fr))">${row.map(renderTooth2d)}</div>`)}
      ${extras.length ? html`<div class="odo-extras"><span class="small muted">${t('Extra teeth:')}</span> ${extras.map((e) => html`<span class="row" style="gap:6px">${renderTooth2d(e.code)}<span class="small muted">${e.positionLabel}</span></span>`)}</div>` : ''}
    </div>

    <ul class="legend">
      ${Object.entries(Teeth.CONDITIONS).map(([k, v]) => html`<li><span class="tooth c-${k}" aria-hidden="true"><span class="mark">${Teeth.MARK[k]}</span></span>${t(v)}</li>`)}
    </ul>
  </div>
  <script src="/js/odontogram3d.js?v=7" defer></script>`;
}
