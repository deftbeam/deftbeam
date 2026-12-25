import { describe, expect, it } from "vitest";

import { parseEnv } from "../../env/schema";

const valid = {
  DATABASE_URL: "postgres://deftbeam:deftbeam@127.0.0.1:5432/deftbeam",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a".repeat(32),
};

describe("analytics variables", () => {
  it("collect nothing by default, with PostHog's US cloud as the host", () => {
    expect(parseEnv(valid)).toMatchObject({
      ANALYTICS_PROVIDER: "none",
      POSTHOG_HOST: "https://us.i.posthog.com",
      ANALYTICS_PAGE_VIEWS: true,
      CLOUDFLARE_WEB_ANALYTICS: false,
    });
  });

  it("read Cloudflare Web Analytics as true or false", () => {
    expect(parseEnv({ ...valid, CLOUDFLARE_WEB_ANALYTICS: "true" }).CLOUDFLARE_WEB_ANALYTICS).toBe(
      true,
    );
    expect(() => parseEnv({ ...valid, CLOUDFLARE_WEB_ANALYTICS: "yes please" })).toThrow(
      /CLOUDFLARE_WEB_ANALYTICS/,
    );
  });

  it("turn page views off with ANALYTICS_PAGE_VIEWS=false", () => {
    expect(parseEnv({ ...valid, ANALYTICS_PAGE_VIEWS: "false" }).ANALYTICS_PAGE_VIEWS).toBe(false);
    expect(() => parseEnv({ ...valid, ANALYTICS_PAGE_VIEWS: "sometimes" })).toThrow(
      /ANALYTICS_PAGE_VIEWS/,
    );
  });

  it("require a key for PostHog", () => {
    expect(() => parseEnv({ ...valid, ANALYTICS_PROVIDER: "posthog" })).toThrow(/POSTHOG_KEY/);
    expect(
      parseEnv({
        ...valid,
        ANALYTICS_PROVIDER: "posthog",
        POSTHOG_KEY: "phc_key",
        POSTHOG_HOST: "https://eu.i.posthog.com",
      }),
    ).toMatchObject({ POSTHOG_HOST: "https://eu.i.posthog.com" });
  });

  it("keep the test outbox to localhost", () => {
    expect(parseEnv({ ...valid, ANALYTICS_PROVIDER: "outbox" }).ANALYTICS_PROVIDER).toBe("outbox");
    expect(() =>
      parseEnv({
        ...valid,
        NEXT_PUBLIC_APP_URL: "https://app.example.com",
        ANALYTICS_PROVIDER: "outbox",
      }),
    ).toThrow(/ANALYTICS_PROVIDER/);
  });
});
