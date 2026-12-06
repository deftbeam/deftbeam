---
name: add-job
description: Add background work (a retry, a scheduled daily task, anything that must not be lost or block a request) as a pg-boss job defined with `defineJob()`, safe to repeat and working under every `JOBS_RUNNER`. Use when asked to run something in the background, later, on a schedule, or with retries.
---

# Add a background job

Jobs run in the same PostgreSQL database (pg-boss), started by the app server, a `pnpm jobs:work`
worker or a cron route (`JOBS_RUNNER=app`, `worker`, `cron`). The same job code runs in all
three, including outside Next.js, which decides most of the rules below.

## 0. Before you start

- Read `docs/jobs.md` ("Adding a job") and `AGENTS.md` ("Background jobs").
- Decide: queued from an action (with data), or `daily: true` (no data)? How many retries? Can
  bursts happen (then it needs a `dedupeKey`)? Ask if the requirement doesn't say.

## Steps

1. **Define it** with `defineJob()` from `src/lib/jobs/define.ts`, next to the code it belongs to
   (a feature's job in `src/features/<name>/`, imported by the registry): name, `options`
   (`retryLimit`, `retryDelay`, `retryBackoff`), `describe` (what the logs show about one job:
   IDs, never personal data) and `run(data, { env, db, enqueue })`. Use the `env`, `db` and
   `enqueue` it's given: never import `@/lib/env`, `@/lib/db`, `@/lib/auth/*`,
   `@/i18n/navigation` or anything `server-only` (use `localizedPath()` for links).
2. **Make it safe to repeat:** a worker can stop halfway and the job runs again.
   - Effects in the database: claim the work and write its effect in **one transaction** (an
     `UPDATE ... WHERE sent_at IS NULL RETURNING` on a column you add, then the writes), so a
     second run finds it claimed. A new column means `pnpm db:generate` and `pnpm db:migrate`.
   - Effects outside it (an email, a call to another service) can't share that transaction.
     Choose and say which: claim first and act after the commit (a crash loses one, never sends
     two), or act first and claim after (a crash sends twice, never loses one). Emails are
     queued after the commit with `enqueue`, so they get the email job's own retries.
   - **Telling people:** a job can't call `notify()` (it's `server-only`). Call
     `notifyMembers()` from `src/lib/notifications/members.ts` with the job's `db` and `env`, as
     "From a background job" in `docs/notifications.md` describes. It isn't idempotent by
     itself: the claim above is what stops a second notice. A new notification type follows
     "Adding a type" in that doc, including its row in the "What's included" table.
3. **Tenant data:** the organization ID goes in the job's data from `requireOrg()` when it's
   queued, never from the browser; the job filters by it.
4. **Bursts:** if one organization can queue many in a row and the job reads the latest state
   when it runs, set `dedupeKey: (data) => data.organizationId`. A queue's policy is fixed when it's
   first created, so add it to a new job, not an existing queue.
5. **List it** in `jobs` in `src/lib/jobs/registry.ts`.
6. **Queue it** with `enqueue(job, data)` from `@/lib/jobs/server`, after the write it depends on.
   `await` it when the request must fail if queueing fails; wrap it in `after()` (from
   `next/server`) when the write must stand on its own, as `notify()` calls do. Scheduled work is
   `daily: true` instead, which means the same in every runner.
7. **Errors:** throw what you can't handle. The runner reports each failed attempt and the last
   one (see error reporting's docs page); log with `createLogger()`, not `console`.

## Tests

- A unit test beside the job for its `run`, with a fake `db` (there's no test database for unit
  tests; `src/lib/jobs/__tests__/cleanup.test.ts` and `src/lib/jobs/__tests__/email.test.ts` show
  fakes), covering: the second run changes nothing; another organization's record is untouched; a
  failure inside the transaction leaves the work unclaimed, so the retry does it.
- If people see its effect, an e2e test that waits for it, like `e2e/jobs.spec.ts`. The tests run on
  a database of their own, so a `pnpm dev` doesn't take their jobs (unless it's on their port).

## Done when

- `pnpm check` passes, including the repeat test. It and `pnpm db:generate` need a `.env`
  (`pnpm dev:setup` writes one).
- The job ran locally under `JOBS_RUNNER=app` (the default) and once with `pnpm jobs:work` and
  `JOBS_RUNNER=worker`; `pnpm dev:doctor` reports the jobs as being processed. If you can't run
  them (no database you may use), say so: the unit tests don't prove the job is registered.
- Note that in the public demo (`DEMO_MODE`) emails queued by jobs are dropped, not shown in the
  demo inbox.
- Report what you ran and its output.

## Mistakes to avoid

- Importing `@/lib/db` in job code: it works in `pnpm dev` and fails in the worker.
- A job that sends an email twice when retried: mark it sent in the same step, or check first.
- Changing `dedupeKey` or retry policy on an existing queue and expecting it to apply: it doesn't.
