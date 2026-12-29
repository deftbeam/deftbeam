# Background jobs

Work that shouldn't happen while someone waits for a page, or that must happen even if nobody
visits, runs as a background job: retrying emails that failed to send, and a daily cleanup. Jobs
are stored in your PostgreSQL database with [pg-boss](https://github.com/timgit/pg-boss), so
there's no extra service to run or pay for, locally or in production.

All of it lives in `src/lib/jobs/`, the only folder that imports pg-boss.

## Where jobs run

One environment variable, `JOBS_RUNNER`, says which process handles the queue:

| `JOBS_RUNNER`   | Who processes jobs                                     | Use it for                                      |
| --------------- | ------------------------------------------------------ | ----------------------------------------------- |
| `app` (default) | The app server itself (`pnpm dev`, `pnpm start`)       | Local development and a single server or VPS    |
| `worker`        | A separate `pnpm jobs:work` process; the app only adds | Docker: a second container from the same image  |
| `cron`          | `GET /api/jobs/run`, called on a schedule              | Vercel and other platforms without long-running |
|                 |                                                        | processes (required on Vercel)                  |

- **app**: nothing to set up. Jobs start with the server and stop with it.
- **worker**: run `pnpm jobs:work` (or the Compose `worker` service, see
  [deployment.md](deployment.md#docker-compose)) and set `JOBS_RUNNER=worker` for the app. You can run
  several workers; each job runs once. On `SIGTERM` (`docker stop`, Ctrl+C) a worker gives the
  jobs in progress up to 20 seconds to finish; `docker stop` waits only 10 seconds unless you
  pass `-t 30`. A job cut off midway is retried.
- **cron**: set `CRON_SECRET` too. Each call must send `Authorization: Bearer <CRON_SECRET>`,
  which Vercel Cron does by itself; `vercel.json` already schedules the call. A call processes
  everything that's due for up to 40 seconds, then returns `{"processed": <count>}`. With any
  other `JOBS_RUNNER` the route answers 404.

A process that handles jobs takes up to 10 at a time from each queue, and keeps fetching while
there are more, so a burst doesn't wait out the polling interval job by job. Each job succeeds,
fails or retries on its own.

`pnpm dev:doctor` shows whether something is processing jobs, how many are waiting, and how many
failed recently.

## What runs

**Email retries.** Every email is sent immediately, as it always was. Only when sending fails
(the provider is down, a timeout, a rejected login) is the rendered email queued and retried:
once as soon as the queue is processed, then three more times with growing gaps, about 5, 10
and 20 minutes. The fifth and last attempt comes 35 to 70 minutes after the first; if it fails
too, the error is logged (`job failed, no retries left`, with the job `email` and `attempt` 4,
counting the queue's attempts) and the email is dropped. The policy is `emailJob` in `src/lib/jobs/email.ts`.

Queued emails contain their sign-in and reset links, so finished email jobs are deleted after a
day. With `JOBS_RUNNER=cron`, a failed email waits for the next cron call, so call it often
enough for your emails (every 10 minutes is a good choice where your plan allows it).

**Daily cleanup** (`src/lib/jobs/cleanup.ts`) deletes rows that can no longer be used:

- expired email verification and reset tokens, and expired sessions;
- invitations 30 days after they expired (until then an old link still says "expired");
- processed billing webhook events after 90 days, well past how long Stripe keeps retrying;
- notifications after 90 days, read or not ([notifications.md](notifications.md)).

It runs at 03:00 UTC with `JOBS_RUNNER=app` or `worker`, and on the first cron call of each UTC
day with `JOBS_RUNNER=cron`. If the app was down at 03:00, it runs once when it's back.

## Trying out retries locally

The local outbox can pretend to be down for one address. Create an empty file named after the
recipient in `.outbox/fail-next/`:

```bash
mkdir -p .outbox/fail-next
touch .outbox/fail-next/ada@example.com
```

The next email to that address fails (the terminal shows `will retry`), the file is removed, and
a moment later the queued retry writes the email to `.outbox/`. The end-to-end test in
`e2e/jobs.spec.ts` does exactly this.

## Adding a job

1. Define it next to the code it belongs to, or in `src/lib/jobs/`:

   ```ts
   import { defineJob } from "@/lib/jobs/define";

   export const reportJob = defineJob<{ organizationId: string }>({
     name: "monthly-report",
     options: { retryLimit: 3, retryDelay: 60, retryBackoff: true },
     run: async ({ organizationId }, { env, db }) => {
       // ... use `db` and `env` from the context, not `@/lib/db` or `@/lib/env`
     },
   });
   ```

2. List it in `jobs` in `src/lib/jobs/registry.ts`.
3. Queue one from a Server Action or route: `await enqueue(reportJob, { organizationId })` with
   `enqueue` from `@/lib/jobs/server`. For something that should happen every day instead, set
   `daily: true` and leave out the data (`defineJob<null>`). To run it later, pass
   `{ delaySeconds }` as the third argument (also from a job's own `enqueue`), for example for a
   retry schedule of your own. When losing the job would leave the change half done, queue it in the
   change's transaction with `{ tx }`: both are saved, or neither is.

   ```ts
   await db.transaction(async (tx) => {
     await tx.delete(report).where(eq(report.id, id));
     await enqueue(reportJob, { organizationId }, { tx });
   });
   ```

   Do slow work, such as a request to another service, before the transaction, and let an error from
   `enqueue()` pass, so the change is undone too.

   To do the work at once and keep the job only in case the server stops, queue it in the change's
   transaction with `{ tx, id, delaySeconds }`, do the work after the commit, then take the job back
   with `dequeue(job, id)`.

Jobs get the environment and their own database connection as arguments because the worker
runs outside Next.js, where modules marked `server-only` (such as `@/lib/db`) can't be imported.
A job may run more than once (a worker can stop halfway), so make it safe to repeat: check
whether the work is already done before doing it. For anything tenant-owned, pass the
organization ID in the data from `requireOrg()`, as everywhere else.

A job that reads the latest state when it runs can set `dedupeKey: (data) => key`: while one
job with that key is waiting, queueing another does nothing (keyed by organization ID, a burst
of changes to one organization makes one job). The queue's policy is fixed when it's first
created, so add `dedupeKey` to a new job rather than an existing queue.

`options` are pg-boss's job and [queue options](https://pgboss.io/api/queues): `retryLimit` (retries after
the first attempt), `retryDelay` (seconds), `retryBackoff`, `expireInSeconds` (how long one
attempt may take, default 15 minutes) and `deleteAfterSeconds` (how long finished jobs are kept).

## Where the data is

pg-boss keeps its tables in their own `pgboss` schema, which it creates and upgrades by itself
when the app, the worker or the cron route first starts. They're not part of the Drizzle schema
or `drizzle/` migrations, and `pnpm db:generate` ignores them. To look at the queue, query the
`pgboss.job` table with any SQL client.

## Moving to a hosted queue

There's no Redis to plan for: the queue lives in PostgreSQL, so a bigger database is the only thing
that grows with it. The kit's own jobs (email retries and daily tasks) are a light load. When
yours grow, first move them off the web servers with `JOBS_RUNNER=worker` and run more worker
containers; change the queue only once its tables show up as a real share of the database's load.
That's also why setup doesn't ask you to choose between Redis and PostgreSQL for jobs: there is
one queue, and moving to another is a change to the two files below, not an install option.

If you outgrow pg-boss or prefer a hosted service (Inngest, Trigger.dev, QStash, SQS), the jobs
themselves don't change: reimplement `enqueue()` in `src/lib/jobs/server.ts` and the functions in
`src/lib/jobs/runner.ts` (`startRunner`, `runDueJobs`) on top of the new service, keeping
`defineJob` and the registry. A queue outside your database can't take part in a transaction: for
`{ tx }`, save the job in a table of your own and send it from there.
