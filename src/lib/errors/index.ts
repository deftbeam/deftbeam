import { errorListeners } from "./listeners";
import type { Env } from "../env/schema";
import { createLogger } from "../logger";

// Where unexpected errors go: server requests (src/instrumentation.ts), background jobs
// (lib/jobs/runner.ts) and the browser's error pages. They're already in the server's log; this
// hands them to the listeners in ./error-listeners.ts, such as error reporting
// (lib/monitoring, ERROR_REPORTING). Plain TypeScript with no `server-only`: jobs use it too.

export type ErrorContext = {
  /** Where it happened. */
  source: "request" | "job" | "browser";
  /**
   * `warning` for a failure that will be retried, `fatal` for one on a money path
   * (lib/monitoring/levels.ts). Default `error`.
   */
  level?: "fatal" | "error" | "warning";
  request?: {
    method: string;
    /** The path with its query string, as requested. Reporters remove sensitive values. */
    path: string;
    /** Next.js's route file and kind (render, route, action, proxy) for server requests. */
    route?: string;
    routeType?: string;
  };
  job?: { name: string; id: string; attempt: number; final: boolean };
  userId?: string;
  organizationId?: string;
  /** Sent only when ERROR_REPORTING_PII=true. */
  email?: string;
  /** Next.js's identifier for a server error, also shown on the error page. */
  digest?: string;
  /**
   * Set when the report announces a finding rather than a failure (a scheduled check reporting
   * what it found): its name, sent as Sentry's `alert` tag, so triage can tell it from a bug.
   */
  alert?: string;
};

export type ErrorListener = (error: unknown, context: ErrorContext, env: Env) => Promise<void>;

const log = createLogger("errors");

/**
 * Hands an unexpected error to every listener. Never throws: a listener that fails is logged,
 * and the others still run.
 */
export async function reportError(error: unknown, context: ErrorContext, env: Env) {
  const results = await Promise.allSettled(
    errorListeners.map((listener) => listener(error, context, env)),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      log.warn("an error listener failed", { error: result.reason });
    }
  }
}
