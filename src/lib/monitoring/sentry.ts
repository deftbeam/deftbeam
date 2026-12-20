import type { ErrorReport } from "./report";

// Sends reports to Sentry over its documented envelope protocol
// (develop.sentry.dev/sdk/foundations/envelopes/), with fetch and no SDK: Sentry's own server
// SDK brings OpenTelemetry and its bundler plugins with it. Any service that accepts Sentry's
// protocol (GlitchTip, Bugsink, self-hosted Sentry) works the same.

const CLIENT = "deftbeam/1";

/** Where a DSN's envelopes go, with the key in the query string (Sentry's API version 7). */
export function envelopeUrl(dsn: string): string {
  const url = new URL(dsn);
  const segments = url.pathname.split("/").filter(Boolean);
  const projectId = segments.pop();
  if (!url.username || !projectId) throw new Error("SENTRY_DSN has no key or project ID");
  const prefix = segments.length ? `/${segments.join("/")}` : "";
  const query = new URLSearchParams({
    sentry_version: "7",
    sentry_key: url.username,
    sentry_client: CLIENT,
  });
  return `${url.protocol}//${url.host}${prefix}/api/${projectId}/envelope/?${query}`;
}

/** The event in Sentry's format (develop.sentry.dev/sdk/foundations/envelopes/event-payloads/). */
export function toSentryEvent(report: ErrorReport) {
  const tags: Record<string, string> = { source: report.source };
  if (report.request?.routeType) tags.routeType = report.request.routeType;
  if (report.job) tags.job = report.job.name;
  if (report.user?.organizationId) tags.organizationId = report.user.organizationId;
  if (report.alert) tags.alert = report.alert;
  return {
    event_id: report.id,
    timestamp: report.time.getTime() / 1000,
    platform: "javascript",
    level: report.level,
    logger: report.source,
    environment: report.environment,
    release: report.release,
    tags,
    transaction: report.request?.route ?? report.job?.name,
    user: report.user && { id: report.user.id, email: report.user.email },
    request: report.request && { method: report.request.method, url: report.request.path },
    extra: {
      ...(report.digest ? { digest: report.digest } : {}),
      ...(report.job ? { job: report.job } : {}),
    },
    exception: {
      values: report.exceptions.map((exception) => ({
        type: exception.type,
        value: exception.message,
        mechanism: { type: "generic", handled: true },
        ...(exception.frames.length
          ? {
              stacktrace: {
                frames: exception.frames.map((frame) => ({
                  filename: frame.filename,
                  function: frame.function,
                  lineno: frame.lineno,
                  colno: frame.colno,
                  in_app: frame.inApp,
                })),
              },
            }
          : {}),
      })),
    },
  };
}

/** One envelope holding one event: headers, item header, payload, each on its own line. */
export function toEnvelope(report: ErrorReport, dsn: string, now = new Date()): string {
  const payload = JSON.stringify(toSentryEvent(report));
  const header = JSON.stringify({ event_id: report.id, sent_at: now.toISOString(), dsn });
  const item = JSON.stringify({
    type: "event",
    content_type: "application/json",
    length: Buffer.byteLength(payload),
  });
  return `${header}\n${item}\n${payload}\n`;
}

/**
 * How long Sentry asked us to stop sending errors, in seconds: X-Sentry-Rate-Limits entries for
 * all categories or `error`, else Retry-After, else 60 seconds on a 429.
 */
export function rateLimitSeconds(status: number, headers: Headers): number {
  const limits = headers.get("x-sentry-rate-limits");
  if (limits) {
    const seconds = limits
      .split(",")
      .map((limit) => limit.trim().split(":"))
      .filter(([, categories = ""]) => categories === "" || categories.split(";").includes("error"))
      .map(([retryAfter]) => Number(retryAfter))
      .filter((value) => Number.isFinite(value));
    if (seconds.length) return Math.max(...seconds);
  }
  if (status !== 429) return 0;
  const retryAfter = Number(headers.get("retry-after"));
  return Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60;
}

let pausedUntil = 0;

/** Sends one report. Reports during a rate limit are dropped, as Sentry asks. */
export async function sendToSentry(
  report: ErrorReport,
  dsn: string,
  fetcher: typeof fetch = fetch,
): Promise<"sent" | "rate-limited"> {
  if (Date.now() < pausedUntil) return "rate-limited";
  const response = await fetcher(envelopeUrl(dsn), {
    method: "POST",
    headers: { "content-type": "application/x-sentry-envelope" },
    body: toEnvelope(report, dsn),
    signal: AbortSignal.timeout(5_000),
  });
  const pause = rateLimitSeconds(response.status, response.headers);
  if (pause > 0) pausedUntil = Date.now() + pause * 1000;
  if (response.status === 429) return "rate-limited";
  if (!response.ok) throw new Error(`Sentry answered ${response.status}`);
  return "sent";
}

/** For tests: forget a rate limit. */
export function resetSentryRateLimit() {
  pausedUntil = 0;
}
