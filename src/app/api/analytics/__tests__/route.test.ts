import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../route";

// Pages built while page views were on keep reporting after ANALYTICS_PAGE_VIEWS=false, until the
// next build: the route has to drop what they send.

const mocks = vi.hoisted(() => ({
  env: {
    ANALYTICS_PROVIDER: "console",
    ANALYTICS_PAGE_VIEWS: true,
    NEXT_PUBLIC_APP_URL: "https://app.example.com",
    BETTER_AUTH_SECRET: "a".repeat(32),
  },
  getSession: vi.fn(async () => null),
  after: vi.fn(),
}));

vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/analytics/server", () => ({ hasOptedOut: vi.fn() }));
vi.mock("@/lib/events/server", () => ({ clientIp: () => "203.0.113.7" }));

const report = () =>
  POST(
    new Request("https://app.example.com/api/analytics", {
      method: "POST",
      headers: { origin: "https://app.example.com" },
      body: JSON.stringify({ path: "/pricing" }),
    }),
  );

describe("the page view route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.env.ANALYTICS_PAGE_VIEWS = true;
  });

  it("sends a reported page view on", async () => {
    expect((await report()).status).toBe(204);
    expect(mocks.after).toHaveBeenCalledOnce();
  });

  it("drops it, and doesn't read the session, when page views are off", async () => {
    mocks.env.ANALYTICS_PAGE_VIEWS = false;
    expect((await report()).status).toBe(204);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });
});
