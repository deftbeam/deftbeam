import { describe, expect, it, vi } from "vitest";

import { AnalyticsPageViews } from "../analytics-page-views";

const env = vi.hoisted(() => ({ ANALYTICS_PROVIDER: "console", ANALYTICS_PAGE_VIEWS: true }));

vi.mock("@/lib/env", () => ({ env }));
vi.mock("../page-views", () => ({ PageViews: () => null }));

describe("AnalyticsPageViews", () => {
  it("puts the reporter in the page only while page views are on", () => {
    expect(AnalyticsPageViews()).not.toBeNull();
    env.ANALYTICS_PAGE_VIEWS = false;
    expect(AnalyticsPageViews()).toBeNull();
  });
});
