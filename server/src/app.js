import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import assignmentRoutes from './routes/assignments.js';
import authRoutes from './routes/auth.js';
import companyRoutes from './routes/companies.js';
import contactRoutes from './routes/contacts.js';
import notificationRoutes from './routes/notifications.js';
import opsRoutes from './routes/ops.js';
import userRoutes from './routes/users.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/contacts', contactRoutes);
  app.use('/api/assignments', assignmentRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api', opsRoutes);

  serveWebBuild(app);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/**
 * When `web/dist` exists, the API also serves the built SPA. That makes the
 * whole product one deployable service on one origin — no CORS config, and the
 * websocket shares the app's host. In dev this does nothing (no build present)
 * and Vite proxies instead.
 */
function serveWebBuild(app) {
  const dist = path.resolve(fileURLToPath(new URL('../../web/dist', import.meta.url)));
  if (!fs.existsSync(path.join(dist, 'index.html'))) return;

  app.use(express.static(dist, { index: false }));

  // Client-side routes fall through to index.html; /api and /health are already
  // handled above, so they never reach this.
  app.get(/^(?!\/api|\/health|\/socket\.io).*/, (_req, res) => {
    res.sendFile(path.join(dist, 'index.html'));
  });

  console.log(`[api]  serving web build from ${dist}`);
}
