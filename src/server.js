import { config } from './config.js';
import { open } from './db.js';
import { createApp } from './app.js';
import { startWorker } from './worker.js';

open();
const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`Svastha One on ${config.baseUrl}  (${config.env}, WhatsApp: ${config.whatsapp.provider})`);
});

// The retention engine runs inside this process unless a separate worker is deployed.
let stopWorker = () => {};
if (process.env.DISABLE_INLINE_WORKER !== '1') stopWorker = startWorker();

const shutdown = () => { stopWorker(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
