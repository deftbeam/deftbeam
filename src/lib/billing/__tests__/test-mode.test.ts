import { describe, expect, it } from "vitest";

import type { Env } from "@/lib/env/schema";

import { createBillingProvider } from "../provider";

// What PaymentMode tells people who are about to pay. Calling a real charge a test would be worse
// than the reverse, so anything that isn't clearly a test key counts as real.

const env = (values: Partial<Env>) =>
  ({
    BETTER_AUTH_SECRET: "a".repeat(32),
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    STRIPE_WEBHOOK_SECRET: "whsec_x",
    ...values,
  }) as Env;

describe("testMode", () => {
  it.each([
    ["sk_test_x", true],
    ["rk_test_x", true],
    ["sk_live_x", false],
    ["rk_live_x", false],
    ["something_else", false],
  ])("Stripe with the key %s: %s", (key, expected) => {
    const provider = createBillingProvider(
      env({ BILLING_PROVIDER: "stripe", STRIPE_SECRET_KEY: key }),
    );
    expect(provider.testMode).toBe(expected);
  });

  it("is a test with the local provider, and not without a provider", () => {
    expect(createBillingProvider(env({ BILLING_PROVIDER: "local" })).testMode).toBe(true);
    expect(createBillingProvider(env({ BILLING_PROVIDER: "none" })).testMode).toBe(false);
  });
});
