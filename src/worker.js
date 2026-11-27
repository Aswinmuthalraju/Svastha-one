// Standalone worker: node src/worker.js. Runs the retention engine every minute.
// server.js also runs this loop unless DISABLE_INLINE_WORKER=1 (set it when running a separate worker).
import { tick } from './scheduler.js';
import { purgeExpiredSessions } from './lib/auth.js';

export function startWorker(everyMs = 60_000) {
  const run = async () => {
    try { const s = await tick(); if (Object.values(s).some(Boolean)) console.log('[worker]', JSON.stringify(s)); purgeExpiredSessions(); }
    catch (e) { console.error('[worker] tick failed', e); }
  };
  run();
  const h = setInterval(run, everyMs);
  h.unref?.();
  return () => clearInterval(h);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('[worker] started');
  startWorker();
  setInterval(() => {}, 1 << 30);
}
