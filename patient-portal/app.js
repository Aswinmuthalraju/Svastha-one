import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/config.js';
import * as mw from '../src/middleware.js';
import { router as patientRouter } from '../src/routes/patient.js';
import { router as publicRouter } from '../src/routes/public.js';
import { router as entryRouter } from '../src/routes/entry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootPublic = path.join(here, '..', 'public');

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

  app.get('/', (req, res) => res.redirect(req.patientSession ? '/p' : '/p/login'));
  app.use('/p', patientRouter);
  app.use('/', entryRouter);
  app.use('/', publicRouter);

  app.use(mw.notFound);
  app.use(mw.errorHandler);
  return app;
}
