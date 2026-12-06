import { z } from "zod";

import { envModule, isLocalUrl } from "../env/module";

import { LEVELS } from "./levels";

// Error reporting's variables (docs/monitoring.md). Relative imports only: env/schema.ts loads
// this outside Next.js.
export const monitoringEnv = envModule({
  shape: {
    // Where unexpected errors go: `console` (the server's log only), `sentry` (SENTRY_DSN; any
    // service that accepts Sentry's protocol works) or `outbox` (files in .outbox/errors/, for
    // the tests; localhost only).
    ERROR_REPORTING: z.enum(["console", "sentry", "outbox"]).default("console"),
    SENTRY_DSN: z
      .url({ protocol: /^https?$/, error: "must be the DSN from Sentry's project settings" })
      .optional(),
    // The least serious report sent: `warning` (default, everything), `error` (skips failed job
    // attempts that will be retried) or `fatal` (only money paths, lib/monitoring/levels.ts).
    ERROR_REPORTING_LEVEL: z.enum(LEVELS).default("warning"),
    // Whether reports may include people's email addresses. Off: only user and organization IDs.
    ERROR_REPORTING_PII: z.stringbool({ error: "must be true or false" }).default(false),
    // The release reports are tagged with; on Vercel it defaults to the commit.
    APP_RELEASE: z.string().optional(),
    VERCEL_GIT_COMMIT_SHA: z.string().optional(),
  },
  check(env, ctx) {
    if (env.ERROR_REPORTING === "sentry" && !env.SENTRY_DSN) {
      ctx.addIssue({
        code: "custom",
        path: ["SENTRY_DSN"],
        message: "is required when ERROR_REPORTING=sentry",
      });
    }
    if (env.ERROR_REPORTING === "outbox" && !isLocalUrl(env.NEXT_PUBLIC_APP_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["ERROR_REPORTING"],
        message: "is 'outbox', which only works on localhost; use 'sentry' or 'console'",
      });
    }
  },
});
