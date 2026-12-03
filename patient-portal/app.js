import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';
import * as mw from '../src/middleware.js';
import { html } from '../src/lib/html.js';
import * as D from '../src/domain.js';
import { greetingPage, clinicLogo, langToggle } from '../src/views/layout.js';
import { router as patientRouter } from '../src/routes/patient.js';
import { router as publicRouter } from '../src/routes/public.js';
import { router as entryRouter } from '../src/routes/entry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootPublic = path.join(here, '..', 'public');
const hello = () => { const h = new Date(Date.now() + 330 * 60e3).getUTCHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const todayLabel = () => new Date(Date.now() + 330 * 60e3).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const readLastPatient = (req) => { try { return req.cookies.sv_last_patient ? JSON.parse(req.cookies.sv_last_patient) : null; } catch { return null; } };

export function createPatientApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.isProd) app.set('trust proxy', 1);

  app.use(mw.security);
  app.use('/patient-css', express.static(path.join(here, 'public', 'css'), { maxAge: config.isProd ? '1h' : 0 }));
  app.use(express.static(rootPublic, {
    maxAge: config.isProd ? '1h' : 0,
    setHeaders(res, file) {
      if (file.endsWith('.woff2')) res.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (file.endsWith('.webmanifest')) res.type('application/manifest+json');
      if (file.endsWith('sw.js')) res.set({ 'Service-Worker-Allowed': '/p', 'Cache-Control': 'no-cache' });
    }
  }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(mw.cookies);
  app.use(mw.flash);
  app.use(mw.sameOrigin);
  app.use(mw.loadPatient);
  app.use(mw.language);

  app.get('/', (req, res) => {
    if (req.patientSession) return res.redirect('/p');
    const t = req.t;
    const last = readLastPatient(req);
    const clinic = last?.clinicId ? D.getClinic(last.clinicId) : null;
    const first = last?.name ? last.name.split(' ')[0] : '';
    const greetTitle = last ? `${t(hello())}, ${first}` : `${t(hello())}`;
    const clinicLabel = clinic ? clinic.name : (last?.clinicName || t('Patient Portal'));
    res.send(greetingPage({
      title: clinic ? `${clinic.name} · ${t('Patient Portal')}` : `Svastha One · ${t('Patient Portal')}`,
      lang: req.lang,
      clinic,
      head: '<link rel="stylesheet" href="/patient-css/patient.css?v=6">',
      body: html`<div class="greet-shell" data-entry-greet data-greet-title="${greetTitle}" data-greet-clinic="${clinicLabel}" data-greet-sub="${t('Your dental care portal')}" data-greet-fresh="0">
        <header class="greet-topbar">
          <div class="greet-brand-wrap">
            <a class="brand" href="/">Svastha One</a>
            <span class="greet-city">${clinic ? clinic.name : t('Patient Portal')}</span>
          </div>
          <div class="greet-top-actions">${langToggle(req.lang, '/')}</div>
        </header>
        <main id="main" class="greet-main">
          <div class="greet-hero">
            <span class="greet-pill"><span class="pip-ok" aria-hidden="true"></span>${todayLabel()}</span>
            <div class="greet-identity">
              ${clinic?.logo_path ? clinicLogo(clinic, 'greet-logo') : html`<div class="greet-monogram" aria-hidden="true">S1</div>`}
              <div>
                <p class="greet-hello">${t(hello())}${clinic ? ` · ${clinic.name}` : ''}</p>
                <h1>${last ? first : t('Your Dental Care Portal')}</h1>
              </div>
            </div>
            <p class="lede">${last
              ? t('View your visits, 3D tooth chart, prescriptions, lab reports and consent forms.')
              : t('Sign in with your mobile number to view your visits, 3D tooth chart, prescriptions, lab reports and consent forms.')}</p>
            <div class="greet-actions">
              ${last
                ? html`<a class="btn primary big" href="/p/login?phone=${encodeURIComponent(last.phone)}" autofocus>${t('Continue')} (${first}) →</a>
                    <a class="btn quiet big" href="/p/login?switch=1">${t('Use a different number')}</a>
                    <form method="post" action="/p/forget" class="inline-form"><button class="btn sm quiet" type="submit">${t('Not you?')}</button></form>`
                : html`<a class="btn primary big" href="/p/login" autofocus>${t('Patient sign in')} →</a>`}
            </div>
          </div>
          <aside class="greet-card" aria-label="What is inside">
            <div class="greet-card-head">
              <span class="label">${t('Inside your portal')}</span>
              <span class="small muted">${t('OTP sign-in')}</span>
            </div>
            <dl class="greet-info-list">
              <div><dt>${t('Visits')} &amp; ${t('Treatment plan')}</dt><dd>${t('Upcoming')}</dd></div>
              <div><dt>${t('My Teeth')} (3D)</dt><dd>${t('Tooth chart')}</dd></div>
              <div><dt>${t('Records')} &amp; PDFs</dt><dd>${t('Prescriptions')}</dd></div>
            </dl>
            <div class="greet-card-foot">
              <span class="small muted">${t('No password needed — 6-digit WhatsApp code.')}</span>
              <a class="btn sm" href="/p/login">${t('Sign in')} →</a>
            </div>
          </aside>
        </main>
        <footer class="greet-foot">
          <span>Svastha One · ${t('Patient Portal')}</span>
          <span class="greet-foot-links"><a href="/privacy">${t('Privacy')}</a><a href="/terms">${t('Terms')}</a></span>
        </footer>
      </div>`
    }));
  });
  app.use((req, _res, next) => { req.isPatientPortal = true; next(); });
  app.use('/p', patientRouter);
  app.post('/lang', entryRouter);
  app.get('/logo/:id', entryRouter);
  app.get(['/privacy', '/terms', '/healthz', '/files/:id'], publicRouter);

  app.use(mw.notFound);
  app.use(mw.errorHandler);
  return app;
}
