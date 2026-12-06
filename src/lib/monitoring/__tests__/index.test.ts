import { afterEach, describe, expect, it, vi } from "vitest";

import type { Env } from "../../env/schema";
import { parseEnv } from "../../env/schema";

const sent = vi.hoisted(() => ({ calls: 0, fail: false }));

vi.mock("../sentry", () => ({
  sendToSentry: async () => {
    sent.calls++;
    if (sent.fail) throw new Error("Sentry answered 500");
    return "sent";
  },
}));

const { reportToMonitoring } = await import("../index");

const base = {
  DATABASE_URL: "postgres://u:p@127.0.0.1:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};

afterEach(() => {
  sent.calls = 0;
  sent.fail = false;
  vi.restoreAllMocks();
});

describe("reportToMonitoring", () => {
  it("sends nothing with ERROR_REPORTING=console, the default", async () => {
    await reportToMonitoring(new Error("x"), { source: "job" }, parseEnv(base));
    expect(sent.calls).toBe(0);
  });

  it("logs a failed send instead of throwing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    sent.fail = true;
    const env = { ERROR_REPORTING: "sentry", SENTRY_DSN: "https://k@sentry.test/1" } as Env;
    await expect(
      reportToMonitoring(new Error("x"), { source: "job" }, env),
    ).resolves.toBeUndefined();
    expect(sent.calls).toBe(1);
    expect(warn).toHaveBeenCalledWith(
      "[monitoring] couldn't send an error report to Sentry",
      expect.objectContaining({ message: "Sentry answered 500" }),
    );
  });

  it("keeps reports below ERROR_REPORTING_LEVEL in the log only", async () => {
    const env = {
      ERROR_REPORTING: "sentry",
      SENTRY_DSN: "https://k@sentry.test/1",
      ERROR_REPORTING_LEVEL: "error",
    } as Env;
    // A job attempt that will be retried: not sent.
    await reportToMonitoring(new Error("x"), { source: "job", level: "warning" }, env);
    expect(sent.calls).toBe(0);
    await reportToMonitoring(new Error("x"), { source: "job" }, env);
    await reportToMonitoring(new Error("x"), { source: "request", level: "fatal" }, env);
    expect(sent.calls).toBe(2);
  });
});

describe("error reporting's variables", () => {
  it("needs SENTRY_DSN for Sentry, and keeps the outbox to localhost", () => {
    expect(() => parseEnv({ ...base, ERROR_REPORTING: "sentry" })).toThrow(/SENTRY_DSN/);
    expect(() =>
      parseEnv({
        ...base,
        ERROR_REPORTING: "outbox",
        NEXT_PUBLIC_APP_URL: "https://app.example.com",
      }),
    ).toThrow(/only works on localhost/);
    expect(
      parseEnv({
        ...base,
        ERROR_REPORTING: "sentry",
        SENTRY_DSN: "https://k@o1.ingest.sentry.io/1",
      }),
    ).toMatchObject({ ERROR_REPORTING: "sentry", ERROR_REPORTING_PII: false });
  });
});
