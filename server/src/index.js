import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { startScheduler } from './jobs/scheduler.js';
import { startWorker } from './queue/worker.js';
import { initRealtime } from './realtime.js';

const server = http.createServer(createApp());
initRealtime(server);

const worker = await startWorker();
const scheduler = startScheduler();

server.listen(config.port, () => {
  console.log(`[api]  http://localhost:${config.port}`);
  console.log(`[ws]   socket.io ready, origins: ${config.corsOrigins.join(', ')}`);
});

const shutdown = async (signal) => {
  console.log(`\n[server] ${signal} received, shutting down`);
  scheduler.stop();
  worker.stop();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
