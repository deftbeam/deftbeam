import { describe, expect, it } from "vitest";

import { decideChange } from "../plan-change-policy";
import { PLANS, type Interval, type PaidPlanId } from "../../plans";

const on = (
  plan: PaidPlanId,
  interval: Interval,
  status = "active",
  cancelAt: Date | null = null,
) => ({
  plan,
  interval,
  status,
  cancelAt,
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

  it("refuses any change to a canceled subscription, also in a trial, until it's resumed", () => {
    const end = new Date("2027-01-07T00:00:00Z");
    for (const status of ["active", "trialing"]) {
      expect(decideChange(on("pro", "monthly", status, end), to("pro", "yearly"))).toEqual({
        refused: "canceling",
      });
      expect(decideChange(on("pro", "monthly", status, end), to("business", "monthly"))).toEqual({
        refused: "canceling",
      });
    }
    // The payment comes first: Stripe's portal resumes nothing while one is due.
    expect(decideChange(on("pro", "monthly", "past_due", end), to("pro", "yearly"))).toEqual({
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

  it("keeps free days given with a plan from a bigger one, unless that was given too", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const trial = {
      ...on("pro", "monthly", "trialing"),
      trialEnd: new Date("2027-01-30T12:00:00Z"),
    };
    const longest = Math.max(PLANS.pro.trialDays, PLANS.business.trialDays);
    const free = { when: "now", billing: "none" };

    expect(decideChange(trial, to("business", "monthly"), { now })).toEqual({
      refused: "givenDays",
    });
    // The same plan billed another way, and a smaller plan, were free already.
    expect(decideChange(trial, to("pro", "yearly"), { now })).toMatchObject(free);
    expect(
      decideChange({ ...trial, plan: "business" }, to("pro", "monthly"), { now }),
    ).toMatchObject(free);
    const grant = { plan: "business" as const, endsAt: trial.trialEnd };
    expect(decideChange(trial, to("business", "monthly"), { now, grant })).toMatchObject(free);
    // A bigger plan given for fewer days than are left covers only its own.
    const short = { ...grant, endsAt: new Date(now.getTime() + 10 * 86_400_000) };
    expect(decideChange(trial, to("business", "monthly"), { now, grant: short })).toEqual({
      refused: "givenDays",
    });
    // A trial like any other moves along, also in its first moment.
    const trialEnd = new Date(now.getTime() + longest * 86_400_000 + 60_000);
    expect(decideChange({ ...trial, trialEnd }, to("business", "monthly"), { now })).toMatchObject(
      free,
    );
  });

  it("gives every plan its own rank, so every change has a direction", () => {
    const ranks = Object.values(PLANS).map((plan) => plan.rank);
    expect(new Set(ranks).size).toBe(ranks.length);
  });
});
