import { prisma } from '../db.js';

/**
 * Enqueue a job.
 *
 * Pass `tx` (a Prisma interactive-transaction client) to write the job in the
 * same transaction as the domain change. That is the transactional-outbox
 * guarantee: either the assignment *and* its job are committed, or neither is.
 */
export function enqueue({ type, payload = {}, runAt = new Date(), maxAttempts = 5 }, tx = prisma) {
  return tx.job.create({
    data: {
      type,
      payload: JSON.stringify(payload),
      runAt,
      maxAttempts,
    },
  });
}

/**
 * Claim up to `limit` due jobs.
 *
 * Claiming is a conditional updateMany on `status` — a row can only move
 * PENDING -> PROCESSING once, so two workers (or a restart mid-poll) cannot
 * process the same job twice.
 */
export async function claimDueJobs(limit) {
  const due = await prisma.job.findMany({
    where: { status: 'PENDING', runAt: { lte: new Date() } },
    orderBy: { runAt: 'asc' },
    take: limit,
    select: { id: true },
  });
  if (due.length === 0) return [];

  const claimed = [];
  for (const { id } of due) {
    const result = await prisma.job.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'PROCESSING', lockedAt: new Date(), attempts: { increment: 1 } },
    });
    if (result.count === 1) claimed.push(id);
  }

  if (claimed.length === 0) return [];
  return prisma.job.findMany({ where: { id: { in: claimed } } });
}

export const completeJob = (id) =>
  prisma.job.update({
    where: { id },
    data: { status: 'DONE', processedAt: new Date(), lockedAt: null, lastError: null },
  });

/** Failed jobs retry with exponential backoff until maxAttempts is spent. */
export async function failJob(job, error) {
  const message = String(error?.message ?? error).slice(0, 500);
  const exhausted = job.attempts >= job.maxAttempts;
  const backoffMs = Math.min(2 ** job.attempts * 1000, 60_000);

  return prisma.job.update({
    where: { id: job.id },
    data: {
      status: exhausted ? 'FAILED' : 'PENDING',
      lastError: message,
      lockedAt: null,
      runAt: exhausted ? job.runAt : new Date(Date.now() + backoffMs),
      processedAt: exhausted ? new Date() : null,
    },
  });
}

/** Frees jobs left in PROCESSING by a crash, so they retry after restart. */
export async function requeueStaleJobs(staleAfterMs = 60_000) {
  const result = await prisma.job.updateMany({
    where: { status: 'PROCESSING', lockedAt: { lt: new Date(Date.now() - staleAfterMs) } },
    data: { status: 'PENDING', lockedAt: null },
  });
  if (result.count > 0) console.log(`[queue] requeued ${result.count} stale job(s)`);
  return result.count;
}
