import { afterEach, describe, expect, it } from "vitest";

import { billingCatalog, catalogExtensions, describePrice, planPrices } from "../catalog";
import { PAID_PLAN_IDS, PLANS } from "../../plans";

afterEach(() => {
  catalogExtensions.length = 0;
});

describe("the billing catalog", () => {
  it("has a monthly and a yearly price per paid plan, with config/plans.ts's amounts", () => {
    const prices = planPrices();
    expect(prices).toHaveLength(PAID_PLAN_IDS.length * 2);
    expect(prices[0]).toMatchObject({
      key: "deftbeam_pro_monthly",
      variable: "PRO_MONTHLY",
      product: { key: "deftbeam_pro", name: "Deftbeam Pro" },
      amountCents: PLANS.pro.price!.monthly,
      interval: "month",
    });
  });

  it("adds features' prices, for the providers they're meant for", () => {
    const pack = {
      key: "deftbeam_credits",
      variable: "CREDITS",
      product: { key: "deftbeam_credits", name: "Credits" },
      amountCents: 1000,
      interval: null,
    };
    catalogExtensions.push(() => [pack, { ...pack, key: "only_paddle", providers: ["paddle"] }]);
    expect(billingCatalog("stripe").map((p) => p.key)).toContain("deftbeam_credits");
    expect(billingCatalog("stripe").map((p) => p.key)).not.toContain("only_paddle");
    expect(billingCatalog("paddle").map((p) => p.key)).toContain("only_paddle");
  });

  it("describes a price for messages", () => {
    expect(describePrice(1900, "month")).toBe("$19.00 / month");
    expect(describePrice(3000, null)).toBe("$30.00 once");
  });
});
