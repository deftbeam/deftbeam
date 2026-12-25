import { z } from "zod";

import { envModule, isLocalUrl } from "../env/module";

// Product analytics' variables (docs/analytics.md). Relative imports only: env/schema.ts loads
// this outside Next.js.
export const analyticsEnv = envModule({
  shape: {
    // Where product events and page views go: `none` (nothing is collected), `console` (the
    // server's log, to see what would be sent), `posthog` (POSTHOG_KEY) or `outbox` (files in
    // .outbox/analytics/, for the tests; localhost only).
    ANALYTICS_PROVIDER: z.enum(["none", "console", "posthog", "outbox"]).default("none"),
    // The project API key from PostHog's project settings (it starts with "phc_").
    POSTHOG_KEY: z.string().optional(),
    // PostHog's ingestion address: https://us.i.posthog.com (US cloud, the default),
    // https://eu.i.posthog.com (EU cloud) or your own instance's address.
    POSTHOG_HOST: z
      .url({
        protocol: /^https?$/,
        error: "must be PostHog's address, like https://eu.i.posthog.com",
      })
      .default("https://us.i.posthog.com"),
    // false: browsers report no page views, so only what the server records is sent (sign-ups,
    // new organizations, plan changes). Read when pages are built: build again after changing it.
    ANALYTICS_PAGE_VIEWS: z.stringbool({ error: "must be true or false" }).default(true),
    // true lets Cloudflare Web Analytics' beacon run (the policy blocks it otherwise): real
    // visitors' page loads and Core Web Vitals, per page, in the Cloudflare dashboard, without
    // cookies. Only when the site is behind Cloudflare with Web Analytics turned on there.
    CLOUDFLARE_WEB_ANALYTICS: z.stringbool({ error: "must be true or false" }).default(false),
  },
  check(env, ctx) {
    if (env.ANALYTICS_PROVIDER === "posthog" && !env.POSTHOG_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["POSTHOG_KEY"],
        message: "is required when ANALYTICS_PROVIDER=posthog",
      });
    }
    if (env.ANALYTICS_PROVIDER === "outbox" && !isLocalUrl(env.NEXT_PUBLIC_APP_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["ANALYTICS_PROVIDER"],
        message: "is 'outbox', which only works on localhost; use 'posthog' or 'none'",
      });
    }
  },
});
