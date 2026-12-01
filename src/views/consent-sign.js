/** The patient-facing signing screen, used chairside (staff session) and on the patient's phone. */
import { html, raw } from '../lib/html.js';
import { CONSENT_WORDS } from '../services/consent-templates.js';
import { isMinor } from '../services/consent.js';

export function signingForm(clinic, f, action, flash) {
  const w = CONSENT_WORDS[f.lang];
  const minor = isMinor(f.dob);
  return html`<div class="panel stack signing"><p class="label">${clinic.name}</p><h1>${w.heading}: ${f.title}</h1>
    ${flash ? html`<div class="flash ${flash.type === 'error' ? 'error' : ''}" role="alert">${flash.msg}</div>` : ''}
    <dl class="kv"><dt>${w.patient}</dt><dd>${f.pname}</dd><dt>${w.dentist}</dt><dd>${[f.dname, f.qualification].filter(Boolean).join(', ')}</dd></dl>
    <div class="prose-sm"><h3>${w.risks}</h3><p class="pre">${f.risks_text}</p><h3>${w.benefits}</h3><p class="pre">${f.benefits_text}</p><h3>${w.alternatives}</h3><p class="pre">${f.alternatives_text}</p><h3>${w.declarationHead}</h3><p>${w.declaration}</p></div>
    <form method="post" action="${action}" class="stack" data-signature>
      <label class="check"><input type="checkbox" name="understood" value="1" required> <span>${w.understood}</span></label>
      <div class="field"><label for="signer">${w.signerName}</label><input id="signer" name="signerName" value="${minor ? '' : f.pname}" required autocomplete="off"></div>
      ${minor ? html`<div class="field"><label for="rel">${w.relation}</label><input id="rel" name="signerRelation" required></div>` : ''}
      <div class="field"><label>${w.draw}</label><canvas class="sigpad" width="600" height="220" aria-label="${w.draw}" tabindex="0"></canvas><input type="hidden" name="signature"></div>
      <noscript><p class="callout">Signing on screen needs JavaScript. Ask the clinic for a printed form.</p></noscript>
      <div class="row between"><button type="button" class="btn quiet" data-clear>${w.clear}</button><button class="btn primary big" type="submit">${w.confirm}</button></div>
      <p class="small" data-sig-error role="alert" hidden>${w.draw}</p></form></div>`;
}
