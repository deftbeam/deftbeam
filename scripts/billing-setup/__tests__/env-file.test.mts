import { describe, expect, it } from "vitest";

import { withVariables } from "../env-file.mjs";

describe("withVariables", () => {
  const env = `# Billing
BILLING_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_test_1
STRIPE_PRICE_PRO_MONTHLY=
STRIPE_PRICE_PRO_YEARLY="price_old"
`;

  it("fills empty variables and adds missing ones, never changing one that has a value", () => {
    const { text, written, kept } = withVariables(env, {
      STRIPE_PRICE_PRO_MONTHLY: "price_1",
      STRIPE_PRICE_PRO_YEARLY: "price_2",
      STRIPE_PRICE_BUSINESS_MONTHLY: "price_3",
    });
    expect(text).toBe(`# Billing
BILLING_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_test_1
STRIPE_PRICE_PRO_MONTHLY=price_1
STRIPE_PRICE_PRO_YEARLY="price_old"

# Added by pnpm billing:setup
STRIPE_PRICE_BUSINESS_MONTHLY=price_3
`);
    expect(written).toEqual(["STRIPE_PRICE_PRO_MONTHLY", "STRIPE_PRICE_BUSINESS_MONTHLY"]);
    expect(kept).toEqual([
      { name: "STRIPE_PRICE_PRO_YEARLY", current: "price_old", wanted: "price_2" },
    ]);
  });

  it("reports nothing for a value that's already the same", () => {
    const { written, kept } = withVariables(env, { STRIPE_PRICE_PRO_YEARLY: "price_old" });
    expect(written).toEqual([]);
    expect(kept).toEqual([]);
  });

  it("replaces a value only when told to, keeping the rest of the file", () => {
    const { text, written, kept } = withVariables(
      env,
      { STRIPE_PRICE_PRO_YEARLY: "price_2", STRIPE_SECRET_KEY: "sk_test_2" },
      ["STRIPE_PRICE_PRO_YEARLY"],
    );
    expect(text).toBe(
      env.replace('STRIPE_PRICE_PRO_YEARLY="price_old"', "STRIPE_PRICE_PRO_YEARLY=price_2"),
    );
    expect(written).toEqual(["STRIPE_PRICE_PRO_YEARLY"]);
    expect(kept).toEqual([
      { name: "STRIPE_SECRET_KEY", current: "sk_test_1", wanted: "sk_test_2" },
    ]);
  });

  it("starts a file that doesn't exist yet", () => {
    expect(withVariables("", { A_B: "1" }).text).toBe("\n# Added by pnpm billing:setup\nA_B=1\n");
  });
});
