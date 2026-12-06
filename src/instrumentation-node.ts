import type { Instrumentation } from "next";

import { parseEnv, type Env } from "./lib/env/schema";
import { reportError } from "./lib/errors";
import { createLogger } from "./lib/logger";
import { requestLevel } from "./lib/monitoring/levels";

const log = createLogger("jobs");

// Refuse to start with an invalid environment. next.config.ts already checks it for `next dev`
// and `next build`, but a production server (`next start`, the Docker image) doesn't run
// next.config.ts again, so without this it would start and fail every request instead.
// SKIP_ENV_VALIDATION is only for building images, whose variables arrive at runtime.
let env: Env | undefined;
if (!process.env.SKIP_ENV_VALIDATION) {
  try {
    env = parseEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

// With JOBS_RUNNER=app the server processes background jobs itself. Not while building, and
// only once per process (the dev server can start more than one server instance).
const globalForJobs = globalThis as unknown as { jobsRunnerStarted?: boolean };
if (
  env?.JOBS_RUNNER === "app" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  !globalForJobs.jobsRunnerStarted
) {
  globalForJobs.jobsRunnerStarted = true;
  const { startRunner } = await import("./lib/jobs/runner");
  // Not awaited: the site should still come up when the database is briefly unreachable.
  startRunner(env, "app").catch((error) => {
    globalForJobs.jobsRunnerStarted = false;
    log.error("couldn't start processing jobs in the app server", { error });
  });
}

/** See onRequestError in ./instrumentation.ts. */
export async function reportRequestError(
  ...[error, request, context]: Parameters<Instrumentation.onRequestError>
) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;
  await reportError(
    error,
    {
      source: "request",
      // Fatal on a money path (a payment not recorded), so error services can alert at once.
      level: requestLevel(request.path),
      request: {
        method: request.method,
        path: request.path,
        route: context.routePath,
        routeType: context.routeType,
      },
      digest,
    },
    env ?? (process.env as unknown as Env),
  );
}
