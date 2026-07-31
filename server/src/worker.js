/**
 * Standalone worker entrypoint.
 *
 * The API server already runs this loop in-process (one command for the demo).
 * Use this file when you want the background processing on its own machine —
 * job claiming is atomic, so running both is safe.
 *
 *   node src/worker.js
 *
 * Note: notifications created here are persisted, but live socket delivery
 * requires the socket server, so a split deployment should put a shared
 * pub/sub adapter (e.g. @socket.io/redis-adapter) behind emitToUser.
 */
import { prisma } from './db.js';
import { startScheduler } from './jobs/scheduler.js';
import { startWorker } from './queue/worker.js';

const worker = await startWorker();
const scheduler = startScheduler();
console.log('[worker] standalone worker running');

// Keep the process alive: startWorker unrefs its timer so the API can exit cleanly.
const keepAlive = setInterval(() => {}, 1 << 30);

const shutdown = async () => {
  scheduler.stop();
  worker.stop();
  clearInterval(keepAlive);
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
