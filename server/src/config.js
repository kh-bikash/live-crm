import 'dotenv/config';

const parseOrigins = (value) =>
  (value ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  // Background processing knobs — small numbers keep the demo snappy.
  worker: {
    pollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS ?? 1000),
    batchSize: Number(process.env.WORKER_BATCH_SIZE ?? 10),
    // A follow-up reminder is queued this long after an assignment is created.
    followUpDelayMs: Number(process.env.FOLLOW_UP_DELAY_MS ?? 60_000),
  },
  scheduler: {
    // How often the scheduler sweeps for stale assignments needing a nudge.
    intervalMs: Number(process.env.SCHEDULER_INTERVAL_MS ?? 120_000),
    enabled: process.env.SCHEDULER_ENABLED !== 'false',
  },
  isProduction: process.env.NODE_ENV === 'production',
};

if (config.isProduction && config.jwtSecret.startsWith('dev-only')) {
  console.warn('[config] JWT_SECRET is not set — do not run this in production.');
}
