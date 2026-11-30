// How serious a reported error is, and which ones are sent (docs/monitoring.md, "Levels"). Plain
// TypeScript: the request reporter (src/instrumentation-node.ts) and jobs use it.

/** Least to most serious, as Sentry names them. */
export const LEVELS = ["warning", "error", "fatal"] as const;
export type Level = (typeof LEVELS)[number];

/**
 * Requests whose failure is fatal: someone paid, and their plan isn't recorded until it works.
 * Error services can alert on `fatal` at once (a Sentry alert rule, docs/monitoring.md). A product
 * adds its own money paths here.
 */
export const FATAL_REQUEST_PATHS = ["/api/billing/webhook"];

/** The level of an unhandled error in a request to `path` (with or without its query). */
export function requestLevel(path: string): Level {
  const pathname = path.split("?")[0] ?? path;
  return FATAL_REQUEST_PATHS.some((fatal) => pathname === fatal || pathname.startsWith(`${fatal}/`))
    ? "fatal"
    : "error";
}

/** Whether a report at `level` is sent when ERROR_REPORTING_LEVEL is `minimum`. */
export function reaches(level: Level, minimum: Level): boolean {
  return LEVELS.indexOf(level) >= LEVELS.indexOf(minimum);
}
