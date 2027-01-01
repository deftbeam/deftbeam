import { afterEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ events: [] as unknown[], fail: false }));

vi.mock("../posthog", () => ({
  sendToPosthog: async (event: unknown) => {
    if (sent.fail) throw new Error("PostHog answered 500");
    sent.events.push(event);
  },
}));

const { analyticsEnabled, pageViewsEnabled, track } = await import("../index");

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

  it("counts as off when an image is built without a provider", () => {
    for (const value of [undefined, ""]) {
      const unchecked = { ...posthog, ANALYTICS_PROVIDER: value as unknown as "none" };
      expect(analyticsEnabled(unchecked)).toBe(false);
    }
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

describe("pageViewsEnabled", () => {
  it("needs both analytics and page views on", () => {
    expect(pageViewsEnabled({ ...posthog, ANALYTICS_PAGE_VIEWS: true })).toBe(true);
    expect(pageViewsEnabled({ ...posthog, ANALYTICS_PAGE_VIEWS: false })).toBe(false);
    expect(
      pageViewsEnabled({ ...posthog, ANALYTICS_PROVIDER: "none", ANALYTICS_PAGE_VIEWS: true }),
    ).toBe(false);
  });

  it.each([
    [undefined, true],
    ["", true],
    ["true", true],
    ["TRUE", true],
    ["false", false],
    ["0", false],
  ])("reads %j as %s in a build that doesn't check the environment", (value, expected) => {
    const unchecked = { ...posthog, ANALYTICS_PAGE_VIEWS: value as unknown as boolean };
    expect(pageViewsEnabled(unchecked)).toBe(expected);
  });
});
