# Error reporting and logs

When something fails in production you want to hear about it, with enough context to fix it,
before a customer writes in. Deftbeam reports every unexpected error to the service you choose,
and writes its server log as structured lines you can search.

## Turning it on

One variable, `ERROR_REPORTING`, says where errors go:

| `ERROR_REPORTING`   | Where errors go                                                            |
| ------------------- | -------------------------------------------------------------------------- |
| `console` (default) | The server's log only, as before. Nothing to set up                        |
| `sentry`            | [Sentry](https://sentry.io), or any service that accepts Sentry's protocol |
| `outbox`            | JSON files in `.outbox/errors/`, for the end-to-end tests (localhost only) |

For Sentry, create a project (platform: Next.js or Node.js; either works), copy its DSN from
**Project settings > Client Keys**, and set:

```bash
ERROR_REPORTING=sentry
SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>
```

Sentry's free plan is enough to start. Self-hosted Sentry, [GlitchTip](https://glitchtip.com) and
[Bugsink](https://www.bugsink.com) accept the same DSN and protocol, so they work with the same
two variables.

`pnpm dev:doctor` checks the DSN, and `pnpm dev:doctor --production` warns when a production
environment would only log errors.

Report only where it helps: set these in production's settings, and leave staging and your own
computer on `console`, so tests and experiments don't fill the project.

## Levels and alerts

Each report has a level, least to most serious:

| Level     | What                                                                                    |
| --------- | --------------------------------------------------------------------------------------- |
| `warning` | A background job's attempt that failed and will be retried                              |
| `error`   | Anything else unexpected: a page, an action, a job's last attempt, the browser          |
| `fatal`   | A money path failing: the billing webhook, where a payment becomes a plan (`levels.ts`) |

`ERROR_REPORTING_LEVEL` is the least serious one sent (default `warning`). With `error`, retried
job attempts stay in the server's log and only what still failed is reported. A product adds its
own money paths to `FATAL_REQUEST_PATHS` in `src/lib/monitoring/levels.ts`.

To hear about a fatal error at once, add an alert rule in Sentry: **Alerts > Create Alert >
Issues**, "A new issue is created" or "The issue changes state from resolved to unresolved",
filter **The event's level is equal to fatal**, action **Send a notification** to your email
(or Slack and the other integrations), every time. Sentry's free plan includes it.

## What's reported

| Where                                                             | When                                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Server requests: pages, route handlers, Server Actions, the proxy | Any error they don't handle (Next.js's `onRequestError`)                          |
| Background jobs                                                   | Each failed attempt as a warning; the last one, with no retries left, as an error |
| The billing webhook                                               | As `fatal`: a payment isn't recorded until it works                               |
| The browser                                                       | An error the error pages catch (`app/[locale]/error.tsx`, `app/global-error.tsx`) |

Each report has the error's type, message and stack (with its causes), the route or job, the
release (`APP_RELEASE`, or on Vercel the commit) and the environment. Browser reports also have
the user and organization IDs of the person who saw the error. A server error shown in the
browser carries Next.js's digest, so it's reported once, by the server, and the error page shows
the same digest as a reference a customer can quote.

A report that announces a finding rather than a failure, such as a scheduled check that reports
what it found, passes `alert` in its context (`reportError(error, { source: "job", alert:
"quota-check" })`) and carries it as Sentry's `alert` tag, so triage can tell it apart from a
bug to fix (and filter on it in Sentry's alert rules).

**Never sent:** passwords, tokens, cookies, request headers and bodies. The values of query
parameters that may hold secrets (`token`, `code`, `state`, `key`, `email`...) are replaced with
`[filtered]`, and email addresses in messages with `[email]`. Set `ERROR_REPORTING_PII=true` to
include people's email addresses, if your privacy policy allows it.

Reports go to Sentry over its documented envelope protocol with `fetch`: no SDK is added, so
nothing changes in your bundles or your build. A report that can't be sent is logged and never
fails the request or job, and when Sentry asks to slow down, reports are dropped until it allows
more.

The browser reports through `POST /api/errors`, which takes reports from your own pages only, up
to 16 KB each and 10 a minute per address (per server process).

## Logs

Server code logs through `createLogger()` from `src/lib/logger.ts`:

```ts
import { createLogger } from "@/lib/logger";

const log = createLogger("invoices");
log.info("invoice sent", { organizationId, invoiceId });
log.error("sending the invoice failed", { organizationId, error });
```

In production each line is one JSON object (`time`, `level`, `scope`, `message`, then your
fields; an `error` field keeps its stack), which Vercel, Docker's log drivers and most log
services can search by field. In development the same call prints
`[invoices] invoice sent (organizationId=..., invoiceId=...)`. Logs stay on your servers; only
the error reports above leave them.

## Adding your own listener

Unexpected errors are handed to the listeners in `src/lib/errors/listeners.ts` (server and jobs)
and `src/lib/errors/browser-listeners.ts` (the error pages). Error reporting is the first entry in
each. To also, say, post to a chat channel, add a function to `errorListeners`:

```ts
export const errorListeners: ErrorListener[] = [reportToMonitoring, alertTheTeam];
```

A listener gets the error, its context (`source`, `request`, `job`, `userId`, ...) and the
environment. It runs in jobs too, so it can't import `server-only` modules. A listener that
throws is logged and doesn't stop the others.

## Another service

The service code is in `src/lib/monitoring/`: `report.ts` builds a report and removes sensitive
values, `sentry.ts` sends it. For a service with another protocol, add a file like `sentry.ts`
with a function that sends an `ErrorReport`, a value for `ERROR_REPORTING` in `env.ts`, and its
case in `index.ts`.

## Not included

Tracing and performance monitoring, uptime checks (point an uptime service at `/api/health`),
alert rules (set them in the error service, as above), session replay, and errors the browser throws
outside a page's rendering (an event handler's), which React doesn't hand to error pages.
