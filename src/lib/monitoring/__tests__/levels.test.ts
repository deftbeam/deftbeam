import { describe, expect, it } from "vitest";

import { reaches, requestLevel } from "../levels";

describe("requestLevel", () => {
  it("makes a failed billing webhook fatal: a payment isn't recorded", () => {
    expect(requestLevel("/api/billing/webhook")).toBe("fatal");
    expect(requestLevel("/api/billing/webhook?source=stripe")).toBe("fatal");
    expect(requestLevel("/api/billing/webhook/paddle")).toBe("fatal");
  });

  it("leaves every other request an error", () => {
    expect(requestLevel("/dashboard")).toBe("error");
    expect(requestLevel("/api/billing/webhooks-log")).toBe("error");
    expect(requestLevel("/zh/settings/billing")).toBe("error");
  });
});

describe("reaches", () => {
  it("sends everything at the default, warning", () => {
    expect(reaches("warning", "warning")).toBe(true);
    expect(reaches("error", "warning")).toBe(true);
    expect(reaches("fatal", "warning")).toBe(true);
  });

  it("skips warnings (retried job attempts) from error up", () => {
    expect(reaches("warning", "error")).toBe(false);
    expect(reaches("error", "error")).toBe(true);
    expect(reaches("fatal", "error")).toBe(true);
    expect(reaches("error", "fatal")).toBe(false);
  });
});
