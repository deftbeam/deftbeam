import { describe, expect, it } from "vitest";

import { decideChange } from "../plan-change-policy";
import { PLANS, type Interval, type PaidPlanId } from "../../plans";

const on = (plan: PaidPlanId, interval: Interval, status = "active") => ({
  plan,
  interval,
  status,
});
const to = (plan: PaidPlanId, interval: Interval) => ({ plan, interval });

describe("decideChange", () => {
  it("refuses the plan and interval it's already on", () => {
    expect(decideChange(on("pro", "monthly"), to("pro", "monthly"))).toEqual({ refused: "same" });
  });

  it("refuses any change while a payment is due", () => {
    expect(decideChange(on("pro", "monthly", "past_due"), to("business", "monthly"))).toEqual({
      refused: "unpaid",
    });
  });

  it("applies an upgrade now and charges it now", () => {
    expect(decideChange(on("pro", "monthly"), to("business", "monthly"))).toEqual({
      when: "now",
      billing: "now",
      direction: "upgrade",
    });
    expect(decideChange(on("pro", "yearly"), to("business", "yearly"))).toEqual({
      when: "now",
      billing: "now",
      direction: "upgrade",
    });
  });

  it("applies monthly to yearly now and charges it now, even on a lower plan", () => {
    expect(decideChange(on("pro", "monthly"), to("pro", "yearly"))).toEqual({
      when: "now",
      billing: "now",
      direction: "upgrade",
    });
    expect(decideChange(on("business", "monthly"), to("pro", "yearly"))).toEqual({
      when: "now",
      billing: "now",
      direction: "downgrade",
    });
  });

  it("applies a monthly downgrade now, credited on the next invoice", () => {
    expect(decideChange(on("business", "monthly"), to("pro", "monthly"))).toEqual({
      when: "now",
      billing: "nextInvoice",
      direction: "downgrade",
    });
  });

  it("waits for the renewal for a yearly downgrade or yearly to monthly", () => {
    expect(decideChange(on("business", "yearly"), to("pro", "yearly"))).toEqual({
      when: "renewal",
      direction: "downgrade",
    });
    expect(decideChange(on("pro", "yearly"), to("pro", "monthly"))).toEqual({
      when: "renewal",
      direction: "downgrade",
    });
    // A higher plan, but monthly: its yearly price is the way to upgrade now.
    expect(decideChange(on("pro", "yearly"), to("business", "monthly"))).toEqual({
      when: "renewal",
      direction: "upgrade",
    });
  });

  it("applies every change now and bills nothing during a free trial", () => {
    for (const [plan, interval] of [
      ["business", "monthly"],
      ["pro", "yearly"],
    ] as const) {
      expect(decideChange(on("pro", "monthly", "trialing"), to(plan, interval))).toMatchObject({
        when: "now",
        billing: "none",
      });
    }
    expect(decideChange(on("business", "yearly", "trialing"), to("pro", "monthly"))).toMatchObject({
      when: "now",
      billing: "none",
      direction: "downgrade",
    });
  });

  it("gives every plan its own rank, so every change has a direction", () => {
    const ranks = Object.values(PLANS).map((plan) => plan.rank);
    expect(new Set(ranks).size).toBe(ranks.length);
  });
});
