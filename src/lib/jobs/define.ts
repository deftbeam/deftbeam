import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { SendOptions } from "pg-boss";

import type * as schema from "@/lib/db/schema";
import type { Env } from "@/lib/env/schema";

// Job code also runs outside Next.js (`pnpm jobs:work`), where `server-only` modules such as
// `@/lib/env` and `@/lib/db` can't be imported. So jobs get the environment and a database
// connection passed in, instead of importing them.
export type JobDatabase = PostgresJsDatabase<typeof schema>;

export type EnqueueOptions = {
  /** Run it no sooner than this, for a retry schedule of a job's own. */
  delaySeconds?: number;
  /**
   * The transaction the job belongs to: it's queued when that commits, and never if it rolls back.
   * For a job nothing would queue again if the server stopped between the change and the queueing.
   */
  tx?: Pick<JobDatabase, "execute">;
  /** A UUID of your own for the job, to take it back with `dequeue()`. */
  id?: string;
};

export type JobContext = {
  env: Env;
  db: JobDatabase;
  /** Queues another job, like `enqueue()` from `@/lib/jobs/server` does for app code. */
  enqueue: <Data extends object | null>(
    job: JobDefinition<Data>,
    data: Data,
    options?: EnqueueOptions,
  ) => Promise<void>;
};

export type JobDefinition<Data extends object | null> = {
  /** The queue's name. Keep it stable: queued jobs are stored under it. */
  name: string;
  /** Retries and retention for each job (pg-boss send options). */
  options: SendOptions;
  /**
   * Runs once a day: at 03:00 UTC where a long-running process handles jobs (JOBS_RUNNER=app or
   * worker), and on the first call of /api/jobs/run each UTC day with JOBS_RUNNER=cron.
   */
  daily?: boolean;
  /**
   * Keeps at most one job per key waiting (pg-boss's "short" queue policy): queueing another
   * while one waits does nothing. For jobs that read the latest state when they run, so a waiting
   * one already covers the change, like a seat count sync per organization.
   */
  dedupeKey?: (data: Data) => string;
  /** Names the job in logs without printing its data, which may hold personal details. */
  describe?: (data: Data) => string;
  /** Does the work. Throwing fails this attempt, and the job is retried per `options`. */
  run: (data: Data, context: JobContext) => Promise<void>;
};

export function defineJob<Data extends object | null>(job: JobDefinition<Data>) {
  return job;
}
