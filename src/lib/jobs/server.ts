import "server-only";

import type { PgBoss } from "pg-boss";

import { env } from "@/lib/env";

import type { EnqueueOptions, JobDefinition } from "./define";
import { createBoss, createJobContext, ensureQueues, runDueJobs, sendJob } from "./runner";

// One connection for queueing per server process, opened on first use: most requests never queue
// anything, and the process that runs jobs (JOBS_RUNNER) may be a different one.
const globalForJobs = globalThis as unknown as { jobsProducer?: Promise<PgBoss> };

function producer() {
  globalForJobs.jobsProducer ??= (async () => {
    const boss = createBoss(env, "producer");
    await boss.start();
    await ensureQueues(boss);
    return boss;
  })().catch((error) => {
    // Try again on the next call instead of keeping the failure.
    globalForJobs.jobsProducer = undefined;
    throw error;
  });
  return globalForJobs.jobsProducer;
}

/** Queues a job; whichever process runs jobs (see JOBS_RUNNER) picks it up. */
export async function enqueue<Data extends object | null>(
  job: JobDefinition<Data>,
  data: Data,
  options?: EnqueueOptions,
) {
  await sendJob(await producer(), job, data, options);
}

/** One pass over the due jobs, for /api/jobs/run with JOBS_RUNNER=cron. */
export async function runDueJobsOnce(deadline: number) {
  const boss = createBoss(env, "cron");
  const { context, close } = createJobContext(env, boss);
  try {
    await boss.start();
    return await runDueJobs(boss, context, deadline);
  } finally {
    await boss.stop({ graceful: false });
    await close();
  }
}
