import { afterEach, describe, expect, it, vi } from "vitest";

import { billingCatalog, catalogExtensions, describePrice, planPrices } from "../catalog";
import { CURRENCY, PAID_PLAN_IDS, PLANS } from "../../plans";

// The tests name their own product, so renaming it in config/site.ts (the first edit in a new
// copy) changes none of the keys below; the keys still follow whatever the name is.
vi.mock("../../../../config/site", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../config/site")>();
  return { ...actual, site: { ...actual.site, name: "Acme" } };
});

afterEach(() => {
  catalogExtensions.length = 0;
});

describe("the billing catalog", () => {
  it("has a monthly and a yearly price per paid plan, with config/plans.ts's amounts", () => {
    const prices = planPrices();
    expect(prices).toHaveLength(PAID_PLAN_IDS.length * 2);
    expect(prices[0]).toMatchObject({
      key: "acme_pro_monthly",
      variable: "PRO_MONTHLY",
      product: { key: "acme_pro", name: "Acme Pro" },
      amountCents: PLANS.pro.price!.monthly,
      interval: "month",
    });
  });

  it("adds features' prices, for the providers they're meant for", () => {
    const pack = {
      key: "acme_credits",
      variable: "CREDITS",
      product: { key: "acme_credits", name: "Credits" },
      amountCents: 1000,
      interval: null,
    };
    catalogExtensions.push(() => [pack, { ...pack, key: "only_paddle", providers: ["paddle"] }]);
    expect(billingCatalog("stripe").map((p) => p.key)).toContain("acme_credits");
    expect(billingCatalog("stripe").map((p) => p.key)).not.toContain("only_paddle");
    expect(billingCatalog("paddle").map((p) => p.key)).toContain("only_paddle");
  });

  it("describes a price for messages", () => {
    expect(describePrice(1900, "month", "USD")).toBe("$19.00 / month");
    expect(describePrice(3000, null, "USD")).toBe("$30.00 once");
    // Without one, in the copy's own currency (CURRENCY in config/plans.ts).
    expect(describePrice(1900, "month")).toBe(describePrice(1900, "month", CURRENCY));
    expect(describePrice(1900, "month", "EUR")).toBe("€19.00 / month");
    expect(describePrice(1900, "month", "JPY")).toBe("¥1,900 / month");
  });
});
