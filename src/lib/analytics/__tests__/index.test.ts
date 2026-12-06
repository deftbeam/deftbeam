import { afterEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ events: [] as unknown[], fail: false }));

vi.mock("../posthog", () => ({
  sendToPosthog: async (event: unknown) => {
    if (sent.fail) throw new Error("PostHog answered 500");
    sent.events.push(event);
  },
}));

const { analyticsEnabled, track } = await import("../index");

const event = {
  event: "signed_up",
  distinctId: "user-1",
  anonymous: false,
  properties: { email: "ada@example.com", method: "password" },
  at: new Date("2026-11-11T08:00:00Z"),
};

const posthog = {
  ANALYTICS_PROVIDER: "posthog" as const,
  POSTHOG_KEY: "phc_key",
  POSTHOG_HOST: "https://us.i.posthog.com",
};

afterEach(() => {
  sent.events = [];
  sent.fail = false;
});

describe("track", () => {
  it("sends nothing while analytics is off", async () => {
    await track(event, { ...posthog, ANALYTICS_PROVIDER: "none" });
    expect(sent.events).toEqual([]);
    expect(analyticsEnabled({ ...posthog, ANALYTICS_PROVIDER: "none" })).toBe(false);
  });

  it("sends the event without personal properties", async () => {
    await track(event, posthog);
    expect(sent.events).toEqual([{ ...event, properties: { method: "password" } }]);
  });

  it("never throws when the service fails", async () => {
    sent.fail = true;
    await expect(track(event, posthog)).resolves.toBeUndefined();
  });
});
