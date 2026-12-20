import { afterEach, describe, expect, it, vi } from "vitest";

import { buildReport } from "../report";
import {
  envelopeUrl,
  rateLimitSeconds,
  resetSentryRateLimit,
  sendToSentry,
  toEnvelope,
} from "../sentry";

const DSN = "https://abc123@o1.ingest.sentry.io/4507";

function report() {
  return buildReport(
    new Error("boom"),
    {
      source: "request",
      request: {
        method: "GET",
        path: "/projects",
        route: "/[locale]/(app)/projects",
        routeType: "render",
      },
      digest: "123",
    },
    { pii: false, environment: "production", release: "r1" },
  );
}

afterEach(() => resetSentryRateLimit());

describe("envelopeUrl", () => {
  it("builds the envelope endpoint from a DSN, with the key in the query", () => {
    expect(envelopeUrl(DSN)).toBe(
      "https://o1.ingest.sentry.io/api/4507/envelope/?sentry_version=7&sentry_key=abc123&sentry_client=deftbeam%2F1",
    );
  });

  it("keeps a self-hosted server's port and path", () => {
    expect(envelopeUrl("http://key@errors.example.com:9000/sentry/12")).toMatch(
      /^http:\/\/errors\.example\.com:9000\/sentry\/api\/12\/envelope\/\?/,
    );
  });

  it("refuses a DSN without a key", () => {
    expect(() => envelopeUrl("https://o1.ingest.sentry.io/4507")).toThrow(/no key/);
  });
});

describe("toEnvelope", () => {
  it("is three lines: envelope headers, item headers with the payload's length, the event", () => {
    const sent = report();
    const [headers, item, payload, end] = toEnvelope(
      sent,
      DSN,
      new Date("2026-11-10T00:00:00Z"),
    ).split("\n");
    expect(JSON.parse(headers!)).toEqual({
      event_id: sent.id,
      sent_at: "2026-11-10T00:00:00.000Z",
      dsn: DSN,
    });
    expect(JSON.parse(item!)).toEqual({
      type: "event",
      content_type: "application/json",
      length: Buffer.byteLength(payload!),
    });
    expect(end).toBe("");
    const event = JSON.parse(payload!);
    expect(event).toMatchObject({
      event_id: sent.id,
      platform: "javascript",
      level: "error",
      release: "r1",
      environment: "production",
      transaction: "/[locale]/(app)/projects",
      tags: { source: "request", routeType: "render" },
      request: { method: "GET", url: "/projects" },
      extra: { digest: "123" },
      exception: {
        values: [{ type: "Error", value: "boom", mechanism: { type: "generic", handled: true } }],
      },
    });
    expect(event.exception.values[0].stacktrace.frames.at(-1)).toHaveProperty("in_app");
    expect(event.tags).not.toHaveProperty("alert");
  });

  it("tags a report that announces a finding, so triage can tell it from a bug", () => {
    const alert = buildReport(
      new Error("Quota above 90%"),
      { source: "job", alert: "quota-check" },
      { pii: false, environment: "production" },
    );
    const payload = toEnvelope(alert, DSN).split("\n")[2]!;
    expect(JSON.parse(payload).tags).toEqual({ source: "job", alert: "quota-check" });
  });
});

describe("rateLimitSeconds", () => {
  it("reads X-Sentry-Rate-Limits for errors or all categories, else Retry-After on a 429", () => {
    const limits = (value: string) => new Headers({ "x-sentry-rate-limits": value });
    expect(rateLimitSeconds(200, limits("60::organization, 2700:transaction:project"))).toBe(60);
    expect(rateLimitSeconds(429, limits("120:error;default:key"))).toBe(120);
    expect(rateLimitSeconds(200, limits("300:transaction:project"))).toBe(0);
    expect(rateLimitSeconds(429, new Headers({ "retry-after": "30" }))).toBe(30);
    expect(rateLimitSeconds(429, new Headers())).toBe(60);
    expect(rateLimitSeconds(200, new Headers())).toBe(0);
  });
});

describe("sendToSentry", () => {
  it("posts the envelope, then sends nothing while Sentry's rate limit lasts", async () => {
    const fetcher = vi.fn(
      async () => new Response(null, { status: 429, headers: { "retry-after": "60" } }),
    );
    expect(await sendToSentry(report(), DSN, fetcher)).toBe("rate-limited");
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringContaining("/api/4507/envelope/"),
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/x-sentry-envelope" },
      }),
    );
    expect(await sendToSentry(report(), DSN, fetcher)).toBe("rate-limited");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("throws on a refused report, for the caller to log", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 401 }));
    await expect(sendToSentry(report(), DSN, fetcher)).rejects.toThrow("Sentry answered 401");
  });
});
