import { config } from '../config.js';
import { handlers } from './handlers.js';
import { claimDueJobs, completeJob, failJob, requeueStaleJobs } from './queue.js';

/**
 * Background worker.
 *
 * Runs in-process by default (one command to start the whole demo), but it only
 * talks to the DB — `node src/worker.js` runs the exact same loop as a separate
 * process if you want to scale it out. Claiming is atomic, so both is fine.
 */

let timer = null;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const jobs = await claimDueJobs(config.worker.batchSize);
    for (const job of jobs) {
      const handler = handlers[job.type];
      if (!handler) {
        await failJob(job, new Error(`No handler registered for job type ${job.type}`));
        continue;
      }
      try {
        const result = await handler(JSON.parse(job.payload));
        await completeJob(job.id);
        console.log(`[worker] ${job.type} ${job.id} ->`, result);
      } catch (error) {
        console.error(`[worker] ${job.type} ${job.id} failed:`, error.message);
        await failJob(job, error);
      }
    }
  } catch (error) {
    console.error('[worker] poll failed:', error.message);
  } finally {
    running = false;
  }
}

export async function startWorker() {
  await requeueStaleJobs();
  timer = setInterval(tick, config.worker.pollIntervalMs);
  timer.unref?.();
  console.log(`[worker] polling every ${config.worker.pollIntervalMs}ms`);
  return { stop: () => clearInterval(timer) };
}

/** Exposed so the demo endpoint can force an immediate drain instead of waiting. */
export const drainNow = tick;
