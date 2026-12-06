import { afterEach, describe, expect, it, vi } from "vitest";

import { posthogBodies, sendToPosthog } from "../posthog";
import type { AnalyticsEvent } from "../types";

const at = new Date("2026-11-11T08:00:00Z");

const signedIn: AnalyticsEvent = {
  event: "organization_created",
  distinctId: "user-1",
  anonymous: false,
  organizationId: "org-1",
  group: { created_at: "2026-11-11" },
  properties: {},
  at,
};

afterEach(() => vi.unstubAllGlobals());

describe("posthogBodies", () => {
  it("sends a signed-in event with its organization as a group, and updates the group", () => {
    expect(posthogBodies(signedIn, "phc_key")).toEqual([
      {
        api_key: "phc_key",
        event: "organization_created",
        distinct_id: "user-1",
        properties: { $geoip_disable: true, $groups: { organization: "org-1" } },
        timestamp: "2026-11-11T08:00:00.000Z",
      },
      {
        api_key: "phc_key",
        event: "$groupidentify",
        distinct_id: "user-1",
        properties: {
          $group_type: "organization",
          $group_key: "org-1",
          $group_set: { created_at: "2026-11-11" },
          $geoip_disable: true,
        },
        timestamp: "2026-11-11T08:00:00.000Z",
      },
    ]);
  });

  it("sends a signed-out page view without a person profile or group", () => {
    const [body, ...rest] = posthogBodies(
      {
        event: "$pageview",
        distinctId: "anon_abc",
        anonymous: true,
        organizationId: "org-1",
        properties: { $pathname: "/pricing" },
        at,
      },
      "phc_key",
    );
    expect(rest).toEqual([]);
    expect(body!.properties).toEqual({
      $pathname: "/pricing",
      $geoip_disable: true,
      $process_person_profile: false,
    });
  });
});

describe("sendToPosthog", () => {
  it("posts each body to the capture endpoint of the configured host", async () => {
    const fetch = vi.fn(async () => new Response('{"status":"Ok"}', { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await sendToPosthog(signedIn, "phc_key", "https://eu.i.posthog.com");
    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://eu.i.posthog.com/i/v0/e/");
    expect(JSON.parse(String(init.body)).event).toBe("organization_created");
  });

  it("throws when PostHog refuses the event", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 401 }));
    await expect(sendToPosthog(signedIn, "phc_bad", "https://us.i.posthog.com")).rejects.toThrow(
      /401/,
    );
  });
});
