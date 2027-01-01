import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { fromDrizzle, PgBoss, type Job } from "pg-boss";
import postgres from "postgres";

import * as schema from "@/lib/db/schema";
import type { Env } from "@/lib/env/schema";
import { reportError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

import type { EnqueueOptions, JobContext, JobDefinition } from "./define";
import { jobs } from "./registry";

const log = createLogger("jobs");

// The only module that talks to pg-boss directly (with server.ts for queueing). Moving to a hosted
// queue means reimplementing the exports here and `enqueue()`, not touching the jobs themselves.

/** pg-boss keeps its tables in their own schema, created and upgraded by pg-boss on start. */
export const JOBS_SCHEMA = "pgboss";

const DAILY_AT = "0 3 * * *";

type Role = "app" | "worker" | "cron" | "producer";

export function createBoss(env: Pick<Env, "DATABASE_URL">, role: Role) {
  const processes = role === "app" || role === "worker";
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: JOBS_SCHEMA,
    application_name: `deftbeam-jobs-${role}`,
    instanceName: role,
    max: processes ? 4 : 2,
    // Long-running processes do pg-boss's upkeep and fire daily jobs; with JOBS_RUNNER=cron the
    // route does both itself (runDueJobs).
    supervise: processes,
    schedule: processes,
    // Registered processes are what `pnpm dev:doctor` looks for.
    registerInstance: processes,
  });
  boss.on("error", (error) => log.error("the job queue reported an error", { error }));
  return boss;
}

/**
 * Queues must exist before jobs are sent to them; creating one that exists does nothing (so a
 * queue's policy is fixed when it's first created).
 */
export async function ensureQueues(boss: PgBoss) {
  for (const job of jobs) {
    await boss.createQueue(job.name, job.dedupeKey ? { policy: "short" } : undefined);
  }
}

/** Sends a job with its options and its dedupe key when it has one, as `EnqueueOptions` say. */
export async function sendJob<Data extends object | null>(
  boss: PgBoss,
  job: JobDefinition<Data>,
  data: Data,
  options: EnqueueOptions = {},
) {
  await boss.send(job.name, data, {
    ...job.options,
    ...(job.dedupeKey ? { singletonKey: job.dedupeKey(data) } : {}),
    ...(options.delaySeconds ? { startAfter: options.delaySeconds } : {}),
    ...(options.tx ? { db: fromDrizzle(options.tx, sql) } : {}),
    ...(options.id ? { id: options.id } : {}),
  });
}

/** What jobs get: the environment, their own database connection and a way to queue jobs. */
export function createJobContext(
  env: Env,
  boss: PgBoss,
): { context: JobContext; close: () => Promise<void> } {
  const client = postgres(env.DATABASE_URL, { max: 2, onnotice: () => {} });
  return {
    context: {
      env,
      db: drizzle({ client, schema, casing: "snake_case" }),
      enqueue: (job, data, options) => sendJob(boss, job, data, options),
    },
    close: () => client.end(),
  };
}

/**
 * Runs one attempt of a job, logging and reporting retries (as warnings) and the final failure
 * (lib/errors/index.ts).
 */
export async function runJob(
  job: JobDefinition<never>,
  attempt: Pick<Job<unknown>, "id" | "data" | "retryCount">,
  context: JobContext,
) {
  try {
    await job.run(attempt.data as never, context);
  } catch (error) {
    const final = attempt.retryCount >= (job.options.retryLimit ?? 0);
    const fields = {
      job: job.name,
      id: attempt.id,
      about: job.describe?.(attempt.data as never),
      attempt: attempt.retryCount + 1,
      error,
    };
    if (final) log.error("job failed, no retries left", fields);
    else log.warn("job failed, will retry", fields);
    await reportError(
      error,
      {
        source: "job",
        level: final ? "error" : "warning",
        job: { name: job.name, id: attempt.id, attempt: attempt.retryCount + 1, final },
      },
      context.env,
    );
    throw error;
  }
}

/**
 * Processes jobs in this process until `stop()`: the app server with JOBS_RUNNER=app, or
 * `pnpm jobs:work`.
 */
export async function startRunner(env: Env, role: "app" | "worker") {
  const boss = createBoss(env, role);
  const { context, close } = createJobContext(env, boss);
  await boss.start();
  await ensureQueues(boss);
  for (const job of jobs) {
    // Up to 10 jobs at a time, fetching again at once while batches come back full, so a burst
    // (one job per organization, say) doesn't wait out the polling interval job by job. Each
    // job succeeds or fails, and is retried, on its own.
    await boss.work(
      job.name,
      { batchSize: 10, burstWhenBatchFull: true, perJobResults: true },
      (batch) =>
        Promise.all(
          batch.map(async (attempt) => {
            try {
              await runJob(job, attempt, context);
              return { id: attempt.id, status: "completed" as const };
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              return { id: attempt.id, status: "failed" as const, output: { message } };
            }
          }),
        ),
    );
    if (job.daily) {
      await boss.schedule(job.name, DAILY_AT, null, { ...job.options, tz: "UTC", missed: "once" });
    }
  }
  return {
    async stop() {
      // Lets running jobs finish; anything still running when the timeout ends is retried later.
      await boss.stop({ graceful: true, timeout: 20_000 });
      await close();
    },
  };
}

/**
 * Processes what is due, then returns: for /api/jobs/run with JOBS_RUNNER=cron, where nothing
 * runs between requests. Stops starting new jobs at `deadline` (a timestamp in milliseconds).
 */
export async function runDueJobs(boss: PgBoss, context: JobContext, deadline: number) {
  await ensureQueues(boss);
  for (const job of jobs.filter((job) => job.daily)) {
    // One per UTC day: pg-boss refuses a second job with the same key in the same 24-hour slot,
    // including one that has already finished.
    await boss.send(job.name, null, {
      ...job.options,
      singletonKey: "daily",
      singletonSeconds: 86_400,
    });
  }

  let processed = 0;
  for (const job of jobs) {
    while (Date.now() < deadline) {
      const [attempt] = await boss.fetch(job.name);
      if (!attempt) break;
      try {
        await runJob(job, attempt, context);
        await boss.complete(job.name, attempt.id);
      } catch (error) {
        await boss.fail(job.name, attempt.id, {
          message: error instanceof Error ? error.message : String(error),
        });
      }
      processed++;
    }
  }
  // The upkeep a long-running process would do: retrying jobs that ran too long, deleting old ones.
  await boss.supervise();
  return processed;
}

/** What `pnpm dev:doctor` reports. */
export async function getJobsStatus(env: Pick<Env, "DATABASE_URL">) {
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: JOBS_SCHEMA,
    max: 1,
    supervise: false,
    schedule: false,
    migrate: false,
    registerInstance: false,
  });
  boss.on("error", () => {});
  try {
    try {
      await boss.start();
    } catch (error) {
      // With `migrate: false`, pg-boss refuses to start until its tables exist. They're created
      // when the app (JOBS_RUNNER=app), the worker or the cron route first starts.
      if (error instanceof Error && /not installed/i.test(error.message)) {
        return { installed: false as const };
      }
      throw error;
    }
    const [instances, queues] = await Promise.all([boss.getInstances(), boss.getQueues()]);
    return {
      installed: true as const,
      processors: instances
        .filter((instance) => instance.live && instance.workers.length > 0)
        .map((instance) => `${instance.name ?? "unnamed"} on ${instance.host}`),
      ready: queues.reduce((sum, queue) => sum + queue.readyCount, 0),
      failed: queues.reduce((sum, queue) => sum + queue.failedCount, 0),
    };
  } finally {
    await boss.stop({ graceful: false });
  }
}
