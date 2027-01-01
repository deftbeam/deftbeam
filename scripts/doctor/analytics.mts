import type { Env } from "../../src/lib/env/schema";

import type { DoctorModule } from "./modules.mjs";

// Product analytics' part of `pnpm dev:doctor` (docs/analytics.md). Analytics is optional, so
// nothing here is a warning: it says where events go, or that none are collected.
export const analyticsDoctor: DoctorModule = {
  check(env, { ok }) {
    ok("Product analytics", describe(env));
  },
  production(env, { ok }) {
    ok("Product analytics", describe(env));
  },
};

function describe(env: Env) {
  const where = destination(env.ANALYTICS_PROVIDER, env.POSTHOG_HOST);
  const noPageViews = env.ANALYTICS_PROVIDER !== "none" && !env.ANALYTICS_PAGE_VIEWS;
  return noPageViews ? `${where}; no page views (ANALYTICS_PAGE_VIEWS=false)` : where;
}

function destination(provider: string | undefined, host: string) {
  switch (provider) {
    case "posthog":
      return `PostHog at ${new URL(host).host}`;
    case "console":
      return "console: events go to the server's log only";
    case "outbox":
      return "outbox: events go to .outbox/analytics/ (tests)";
    default:
      return "off: nothing is collected (ANALYTICS_PROVIDER=none)";
  }
}
