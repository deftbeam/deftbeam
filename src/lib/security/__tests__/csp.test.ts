import { describe, expect, it } from "vitest";

import { captchaCsp } from "../../auth/captcha/csp";
import { stripeCsp } from "../../billing/stripe/csp";

import { buildCsp, type CspEnv } from "../csp";
import { securityHeaders } from "../headers";

const production: CspEnv = {
  NODE_ENV: "production",
  NEXT_PUBLIC_APP_URL: "https://app.example.com",
  BILLING_PROVIDER: "stripe",
};

/** The policy as a map of directive to values. */
function parse(policy: string) {
  return Object.fromEntries(
    policy.split("; ").map((part) => {
      const [name, ...values] = part.split(" ");
      return [name, values];
    }),
  );
}

describe("buildCsp", () => {
  it("allows this site only, frames by nobody, no plugins, and HTTPS everywhere", () => {
    const policy = parse(buildCsp(production, []));
    expect(policy["default-src"]).toEqual(["'self'"]);
    expect(policy["script-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(policy["connect-src"]).toEqual(["'self'"]);
    expect(policy["object-src"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'self'"]);
    expect(policy["form-action"]).toEqual(["'self'"]);
    expect(policy["frame-ancestors"]).toEqual(["'none'"]);
    expect(policy["upgrade-insecure-requests"]).toEqual([]);
  });

  it("adds eval and the reload socket in development, and no HTTPS upgrade on localhost", () => {
    const policy = parse(
      buildCsp(
        {
          NODE_ENV: "development",
          NEXT_PUBLIC_APP_URL: "http://localhost:3000",
          BILLING_PROVIDER: "local",
        },
        [],
      ),
    );
    expect(policy["script-src"]).toContain("'unsafe-eval'");
    expect(policy["connect-src"]).toEqual(["'self'", "ws:", "wss:"]);
    expect(policy).not.toHaveProperty("upgrade-insecure-requests");
  });

  it("adds each feature's origins once, after the base", () => {
    const policy = parse(
      buildCsp(production, [
        () => ({ "connect-src": ["https://files.example.com"] }),
        () => ({
          "connect-src": ["https://files.example.com"],
          "frame-src": ["https://pay.example"],
        }),
      ]),
    );
    expect(policy["connect-src"]).toEqual(["'self'", "https://files.example.com"]);
    expect(policy["frame-src"]).toEqual(["'self'", "https://pay.example"]);
  });

  it("loads Turnstile's script and frame only when bot protection uses it", () => {
    const on = parse(buildCsp({ ...production, CAPTCHA_PROVIDER: "turnstile" }, [captchaCsp]));
    expect(on["script-src"]).toContain("https://challenges.cloudflare.com");
    expect(on["frame-src"]).toContain("https://challenges.cloudflare.com");
    expect(buildCsp({ ...production, CAPTCHA_PROVIDER: "none" }, [captchaCsp])).not.toContain(
      "challenges.cloudflare.com",
    );
  });

  it("lets forms reach Stripe only when Stripe is the payment provider", () => {
    expect(parse(buildCsp(production, [stripeCsp]))["form-action"]).toEqual([
      "'self'",
      "https://checkout.stripe.com",
      "https://billing.stripe.com",
    ]);
    expect(
      parse(buildCsp({ ...production, BILLING_PROVIDER: "none" }, [stripeCsp]))["form-action"],
    ).toEqual(["'self'"]);
  });
});

describe("securityHeaders", () => {
  it("sends HSTS in production builds only", () => {
    const names = (production: boolean) => securityHeaders({ production }).map((h) => h.key);
    expect(names(true)).toContain("Strict-Transport-Security");
    expect(names(false)).not.toContain("Strict-Transport-Security");
    expect(names(false)).toEqual(
      expect.arrayContaining(["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options"]),
    );
  });
});
