import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import * as mw from './middleware.js';
import { router as publicRouter } from './routes/public.js';
import { router as authRouter } from './routes/auth.js';
import { router as patientRouter } from './routes/patient.js';
import { router as daily } from './routes/app-daily.js';
import { router as patients } from './routes/app-patients.js';
import { router as manage } from './routes/app-admin.js';
import { router as entry } from './routes/entry.js';
import { router as today } from './routes/app-today.js';
import { router as clinical } from './routes/app-clinical.js';
import { router as lab } from './routes/app-lab.js';
import { router as billing } from './routes/app-billing.js';
import { router as settings } from './routes/app-settings.js';
import { router as setup } from './routes/app-setup.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.isProd) app.set('trust proxy', 1);

  app.use(mw.security);
  app.use(express.static(path.join(here, '..', 'public'), {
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
  app.use(mw.loadStaff);
  app.use(mw.loadPatient);
  app.use(mw.language);

  app.use('/', entry);
  app.use('/p', patientRouter);
  app.use('/', authRouter);
  app.use('/', publicRouter);
  app.use('/app', mw.requireStaff, today, daily, patients, clinical, lab, billing, manage, settings, setup);

  app.use(mw.notFound);
  app.use(mw.errorHandler);
  return app;
}
