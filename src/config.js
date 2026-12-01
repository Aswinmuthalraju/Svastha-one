import path from 'node:path';

const env = process.env;
export const config = {
  env: env.NODE_ENV || 'development',
  isProd: env.NODE_ENV === 'production',
  port: Number(env.PORT || 3000),
  baseUrl: env.BASE_URL || `http://localhost:${env.PORT || 3000}`,
  patientPort: Number(env.PATIENT_PORTAL_PORT || 3001),
  patientPortalUrl: env.PATIENT_PORTAL_URL || `http://localhost:${env.PATIENT_PORTAL_PORT || 3001}`,
  sessionSecret: env.SESSION_SECRET || 'dev-only-secret-change-me',
  dbPath: path.resolve(env.DATABASE_PATH || './data/svastha.db'),
  filesDir: path.resolve(env.FILES_DIR || './data/files'),
  // Required before first-time onboarding can run on a production server.
  setupToken: env.SETUP_TOKEN || '',
  // Uploaded medical files are encrypted at rest with this key.
  fileKey: env.FILE_KEY || (env.NODE_ENV === 'production' ? '' : 'dev-only-file-key'),
  // Tamil screens: 'preview' (shown, labelled as a draft), 'on' (reviewed), 'off'.
  uiTamil: ['on', 'off', 'preview'].includes(env.UI_TAMIL) ? env.UI_TAMIL : (env.NODE_ENV === 'production' ? 'off' : 'preview'),
  mail: { provider: env.MAIL_PROVIDER || 'console', sendUrl: env.MAIL_SEND_URL || '', apiKey: env.MAIL_API_KEY || '', from: env.MAIL_FROM || '' },
  whatsapp: {
    provider: env.WHATSAPP_PROVIDER || 'console',
    sendUrl: env.BSP_SEND_URL || '',
    apiKey: env.BSP_API_KEY || '',
    webhookSecret: env.WEBHOOK_SECRET || 'dev-webhook-secret'
  }
};

// Never start in production on a missing or example secret.
if (config.isProd) {
  const weak = (v) => !v || v.length < 16 || /^(change-me|dev-)/.test(v);
  for (const [name, value] of [['SESSION_SECRET', config.sessionSecret], ['FILE_KEY', config.fileKey], ['WEBHOOK_SECRET', config.whatsapp.webhookSecret]])
    if (weak(value)) throw new Error(`${name} must be set to a long random value (16+ characters) in production. Generate one with: openssl rand -hex 32`);
}
