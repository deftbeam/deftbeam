import { afterEach, describe, expect, it, vi } from "vitest";

import { createLogger } from "../logger";

afterEach(() => vi.restoreAllMocks());

describe("createLogger", () => {
  it("writes one JSON object per line, with the error's stack", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    createLogger("jobs", "json").error("failed", { job: "email", error: new TypeError("boom") });
    const entry = JSON.parse(error.mock.calls[0]![0] as string);
    expect(entry).toMatchObject({
      level: "error",
      scope: "jobs",
      message: "failed",
      job: "email",
      error: { name: "TypeError", message: "boom" },
    });
    expect(entry.error.stack).toContain("TypeError: boom");
    expect(Date.parse(entry.time)).not.toBeNaN();
  });

  it("writes a readable line in development, the error after it", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("down");
    createLogger("email", "text").warn("will retry", { to: "x", attempt: 2, error: failure });
    expect(warn).toHaveBeenCalledWith("[email] will retry (to=x, attempt=2)", failure);
  });

  it("keeps the line when a field can't be serialized", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    createLogger("app", "json").info("hello", { cycle });
    expect(JSON.parse(info.mock.calls[0]![0] as string)).toMatchObject({ message: "hello" });
  });
});
