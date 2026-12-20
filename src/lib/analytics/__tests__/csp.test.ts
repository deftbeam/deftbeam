import { describe, expect, it } from "vitest";

import { buildCsp } from "../../security/csp";
import { cspSources } from "../../security/csp-sources";

import { cloudflareAnalyticsCsp } from "../csp";

const env = {
  NODE_ENV: "production",
  NEXT_PUBLIC_APP_URL: "https://app.test",
  BILLING_PROVIDER: "none",
} as const;

describe("cloudflareAnalyticsCsp", () => {
  it("lets Cloudflare's beacon load and report only when it's turned on", () => {
    const on = buildCsp({ ...env, CLOUDFLARE_WEB_ANALYTICS: true }, [cloudflareAnalyticsCsp]);
    expect(on).toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com/);
    expect(on).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/);
    const off = buildCsp({ ...env, CLOUDFLARE_WEB_ANALYTICS: false }, [cloudflareAnalyticsCsp]);
    expect(off).not.toContain("cloudflareinsights");
    expect(cspSources).toContain(cloudflareAnalyticsCsp);
  });
});
