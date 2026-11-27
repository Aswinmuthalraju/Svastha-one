import path from 'node:path';

const env = process.env;
export const config = {
  env: env.NODE_ENV || 'development',
  isProd: env.NODE_ENV === 'production',
  port: Number(env.PORT || 3000),
  baseUrl: env.BASE_URL || `http://localhost:${env.PORT || 3000}`,
  sessionSecret: env.SESSION_SECRET || 'dev-only-secret-change-me',
  dbPath: path.resolve(env.DATABASE_PATH || './data/svastha.db'),
  filesDir: path.resolve(env.FILES_DIR || './data/files'),
  signupOpen: (env.SIGNUP || 'open') !== 'closed',
  whatsapp: {
    provider: env.WHATSAPP_PROVIDER || 'console',
    sendUrl: env.BSP_SEND_URL || '',
    apiKey: env.BSP_API_KEY || '',
    webhookSecret: env.WEBHOOK_SECRET || 'dev-webhook-secret'
  }
};

if (config.isProd && config.sessionSecret === 'dev-only-secret-change-me') {
  throw new Error('SESSION_SECRET must be set in production');
}
