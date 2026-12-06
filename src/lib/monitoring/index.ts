import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Env } from "../env/schema";
import type { ErrorListener } from "../errors";
import { createLogger } from "../logger";

import { reaches } from "./levels";
import { buildReport, type ErrorReport } from "./report";
import { sendToSentry } from "./sentry";

// Error reporting (docs/monitoring.md): the listener that sends unexpected errors to the service
// ERROR_REPORTING names. Listed in lib/errors/listeners.ts. Plain TypeScript with no
// `server-only`: jobs report through it too.

/** Where ERROR_REPORTING=outbox writes reports; the end-to-end tests read them. */
export const ERRORS_OUTBOX_DIR = path.join(process.cwd(), ".outbox", "errors");

const log = createLogger("monitoring");

async function writeToOutbox(report: ErrorReport) {
  await mkdir(ERRORS_OUTBOX_DIR, { recursive: true });
  const name = `${report.time.toISOString().replaceAll(":", "-")}-${report.id}.json`;
  await writeFile(path.join(ERRORS_OUTBOX_DIR, name), JSON.stringify(report, null, 2));
}

function settingsOf(env: Env) {
  return {
    pii: env.ERROR_REPORTING_PII,
    environment: env.NODE_ENV,
    release: env.APP_RELEASE ?? env.VERCEL_GIT_COMMIT_SHA,
  };
}

export const reportToMonitoring: ErrorListener = async (error, context, env) => {
  // `console` (or unset, with SKIP_ENV_VALIDATION): the error is in the server's log already.
  if (env.ERROR_REPORTING !== "sentry" && env.ERROR_REPORTING !== "outbox") return;
  // Below ERROR_REPORTING_LEVEL it stays in the server's log only.
  if (!reaches(context.level ?? "error", env.ERROR_REPORTING_LEVEL ?? "warning")) return;
  const report = buildReport(error, context, settingsOf(env));
  if (env.ERROR_REPORTING === "outbox") return writeToOutbox(report);
  try {
    await sendToSentry(report, env.SENTRY_DSN!);
  } catch (failure) {
    // Logged, never thrown: a reporting service that's down mustn't fail the request or job.
    log.warn("couldn't send an error report to Sentry", { error: failure });
  }
};
