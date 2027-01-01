import { expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ events: [] as { event: string }[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (work: () => Promise<void>) => void work() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/env", () => ({
  env: { ANALYTICS_PROVIDER: "posthog", POSTHOG_KEY: "phc_key", ANALYTICS_PAGE_VIEWS: false },
}));
vi.mock("../posthog", () => ({
  sendToPosthog: async (event: { event: string }) => void sent.events.push(event),
}));

const { trackProductEvent } = await import("../server");

it("sends what the server records while page views are off", async () => {
  trackProductEvent({ event: "subscription_changed", userId: null, organizationId: "org-1" });
  await vi.waitFor(() => expect(sent.events).toHaveLength(1));
  expect(sent.events[0]).toMatchObject({
    event: "subscription_changed",
    distinctId: "organization:org-1",
  });
});
