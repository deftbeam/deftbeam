// Processes background jobs until stopped: `pnpm jobs:work`. Run it as its own process (a second
// container from the Docker `worker` target) and set JOBS_RUNNER=worker on the app, so only this
// process runs jobs. docs/jobs.md has the details.
import nextEnv from "@next/env";

import { parseEnv, type Env } from "../src/lib/env-schema";
import { startRunner } from "../src/lib/jobs/runner";
import { createLogger } from "../src/lib/logger";

nextEnv.loadEnvConfig(process.cwd());
let env: Env;
try {
  env = parseEnv(process.env);
} catch (error) {
  // Exit code 1 with just the list of problems, as the app server does (instrumentation-node.ts).
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

if (env.JOBS_RUNNER === "app") {
  console.warn(
    "[jobs] JOBS_RUNNER=app: the app server processes jobs too. That works, but to have only this\n" +
      "       worker do it, set JOBS_RUNNER=worker for the app.",
  );
}

const log = createLogger("jobs");
const runner = await startRunner(env, "worker");
log.info("worker started; stop it with Ctrl+C");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    log.info("stopping after the jobs in progress");
    await runner.stop();
    process.exit(0);
  });
}
