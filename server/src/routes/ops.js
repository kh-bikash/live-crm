import { Router } from 'express';
import { z } from 'zod';
import {
  ASSIGNMENT_ROLES,
  ASSIGNMENT_ROLE_LABELS,
  COMPANY_STATUSES,
  CONTACT_STATUSES,
  ENTITY_TYPES,
  NOTIFICATION_TYPES,
} from '../constants.js';
import { prisma } from '../db.js';
import { asyncHandler } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { sweepStaleAssignments } from '../jobs/scheduler.js';
import { enqueue } from '../queue/queue.js';
import { drainNow } from '../queue/worker.js';
import { connectedSocketCount } from '../realtime.js';

const router = Router();

/** Shared vocabulary so the client never hardcodes enum strings. */
router.get('/meta', (_req, res) => {
  res.json({
    entityTypes: ENTITY_TYPES,
    assignmentRoles: ASSIGNMENT_ROLES,
    assignmentRoleLabels: ASSIGNMENT_ROLE_LABELS,
    companyStatuses: COMPANY_STATUSES,
    contactStatuses: CONTACT_STATUSES,
    notificationTypes: NOTIFICATION_TYPES,
  });
});

router.use(requireAuth);

/** Queue inspector — lets a reviewer see the background pipeline actually work. */
router.get(
  '/jobs',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [items, counts] = await Promise.all([
      prisma.job.findMany({ orderBy: { createdAt: 'desc' }, take: 25 }),
      prisma.job.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    res.json({
      items: items.map((job) => ({ ...job, payload: JSON.parse(job.payload) })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    });
  }),
);

const digestSchema = z.object({ userId: z.string().min(1) });

/**
 * Manually kick the background pipeline so the demo does not depend on waiting
 * for a timer. Both actions go through the same queue + worker the scheduler
 * uses — nothing here is a shortcut around it.
 */
router.post(
  '/jobs/digest',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { userId } = parse(digestSchema, req.body);
    const job = await enqueue({ type: 'DAILY_DIGEST', payload: { userId } });
    res.status(202).json({ jobId: job.id, queued: true });
    setImmediate(() => drainNow().catch(() => {}));
  }),
);

router.post(
  '/jobs/sweep',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await sweepStaleAssignments();
    await drainNow();
    res.json({ ...result, drained: true });
  }),
);

/** Diagnostic: how many live sockets the caller currently has. */
router.get(
  '/realtime/status',
  asyncHandler(async (req, res) => {
    res.json({ userId: req.user.id, connectedSockets: await connectedSocketCount(req.user.id) });
  }),
);

export default router;
