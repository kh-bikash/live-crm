import { config } from '../config.js';
import { prisma } from '../db.js';
import { enqueue } from '../queue/queue.js';

/**
 * Scheduled sweep (the "cron" half of the background story).
 *
 * Finds assignments that have gone quiet and enqueues a follow-up reminder for
 * the assignee. Deliberately written as a plain interval rather than a cron lib:
 * it is one dependency fewer, and the sweep is idempotent — it only queues a
 * reminder when the assignee has not already received one for that record
 * recently, so running it twice does not double-notify.
 */

const STALE_AFTER_MS = Number(process.env.STALE_ASSIGNMENT_MS ?? 5 * 60_000);
const REMINDER_COOLDOWN_MS = Number(process.env.REMINDER_COOLDOWN_MS ?? 10 * 60_000);

export async function sweepStaleAssignments() {
  const staleBefore = new Date(Date.now() - STALE_AFTER_MS);
  const cooldownSince = new Date(Date.now() - REMINDER_COOLDOWN_MS);

  const candidates = await prisma.assignment.findMany({
    where: { createdAt: { lt: staleBefore } },
    select: { id: true, userId: true, entityType: true, companyId: true, contactId: true },
    take: 100,
  });

  let queued = 0;
  for (const assignment of candidates) {
    const entityId = assignment.companyId ?? assignment.contactId;
    const recent = await prisma.notification.findFirst({
      where: {
        userId: assignment.userId,
        type: 'FOLLOW_UP_REMINDER',
        entityId,
        createdAt: { gt: cooldownSince },
      },
      select: { id: true },
    });
    if (recent) continue;

    // Skip if a reminder for this assignment is already waiting in the queue.
    const pending = await prisma.job.findFirst({
      where: {
        type: 'FOLLOW_UP_REMINDER',
        status: { in: ['PENDING', 'PROCESSING'] },
        payload: { contains: assignment.id },
      },
      select: { id: true },
    });
    if (pending) continue;

    await enqueue({ type: 'FOLLOW_UP_REMINDER', payload: { assignmentId: assignment.id } });
    queued += 1;
  }

  if (queued > 0) console.log(`[scheduler] queued ${queued} follow-up reminder(s)`);
  return { scanned: candidates.length, queued };
}

export function startScheduler() {
  if (!config.scheduler.enabled) {
    console.log('[scheduler] disabled via SCHEDULER_ENABLED=false');
    return { stop: () => {} };
  }
  const timer = setInterval(() => {
    sweepStaleAssignments().catch((error) =>
      console.error('[scheduler] sweep failed:', error.message),
    );
  }, config.scheduler.intervalMs);
  timer.unref?.();
  console.log(`[scheduler] sweeping every ${config.scheduler.intervalMs}ms`);
  return { stop: () => clearInterval(timer) };
}
