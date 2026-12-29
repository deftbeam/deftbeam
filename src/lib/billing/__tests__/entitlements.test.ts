import { describe, expect, it } from "vitest";

import {
  accountAtProvider,
  paysPreviousProvider,
  blocksDeletion,
  can,
  canStore,
  effectivePlan,
  formatLimit,
  hasAccess,
  planInEffect,
  trialDaysFor,
  trialDaysLeft,
  type PlanGrant,
} from "../entitlements";
import { billableQuantity, PLANS, type Plan, type PlanId } from "../plans";

describe("effectivePlan", () => {
  it("is Free without a subscription", () => {
    expect(effectivePlan(null)).toBe(PLANS.free);
    expect(effectivePlan(undefined)).toBe(PLANS.free);
  });

  it.each(["active", "trialing", "past_due"])("keeps the paid plan while %s", (status) => {
    expect(effectivePlan({ plan: "pro", status })).toBe(PLANS.pro);
  });

  it.each(["canceled", "incomplete", "incomplete_expired", "unpaid", "paused", null])(
    "falls back to Free when %s",
    (status) => {
      expect(effectivePlan({ plan: "business", status })).toBe(PLANS.free);
    },
  );

  it("falls back to Free for a plan that no longer exists", () => {
    expect(effectivePlan({ plan: "enterprise-2019", status: "active" })).toBe(PLANS.free);
  });
});

describe("planInEffect", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const later = new Date("2026-12-01T00:00:00Z");
  const earlier = new Date("2026-11-01T00:00:00Z");

  it("is the subscription's plan without a grant", () => {
    expect(planInEffect({ plan: "pro", status: "active" }, [], now)).toEqual({
      plan: PLANS.pro,
      grant: null,
    });
    expect(planInEffect(null, [null], now)).toEqual({ plan: PLANS.free, grant: null });
  });

  it("gives a higher granted plan while the grant lasts", () => {
    const grant = { plan: "business" as const, endsAt: later };
    expect(planInEffect(null, [grant], now)).toEqual({ plan: PLANS.business, grant });
    expect(planInEffect({ plan: "pro", status: "active" }, [grant], now)).toEqual({
      plan: PLANS.business,
      grant,
    });
  });

  it("never takes away a higher subscription", () => {
    const grant = { plan: "pro" as const, endsAt: later };
    expect(planInEffect({ plan: "business", status: "active" }, [grant], now)).toEqual({
      plan: PLANS.business,
      grant: null,
    });
  });

  it("falls back once the grant has ended", () => {
    const grant = { plan: "business" as const, endsAt: earlier };
    expect(planInEffect({ plan: "pro", status: "active" }, [grant], now)).toEqual({
      plan: PLANS.pro,
      grant: null,
    });
    expect(planInEffect(null, [{ plan: "business", endsAt: now }], now).plan).toBe(PLANS.free);
  });

  it("ignores a granted plan that no longer exists", () => {
    const grant = { plan: "enterprise-2019", endsAt: later } as unknown as PlanGrant;
    expect(planInEffect(null, [grant], now).plan).toBe(PLANS.free);
  });
});

describe("can", () => {
  // Plans of the test's own, so a copy's limits in config/plans.ts change nothing here.
  it("allows usage below the limit and refuses at the limit", () => {
    const three: Plan = { ...PLANS.free, limits: { ...PLANS.free.limits, projects: 3 } };
    const fifty: Plan = { ...PLANS.pro, limits: { ...PLANS.pro.limits, projects: 50 } };
    expect(can(three, "projects", 2)).toBe(true);
    expect(can(three, "projects", 3)).toBe(false);
    expect(can(fifty, "projects", 3)).toBe(true);
  });

  it("never refuses an unlimited limit", () => {
    expect(can(PLANS.business, "projects", 1_000_000)).toBe(true);
  });
});

describe("helpers", () => {
  it("hasAccess treats missing statuses as no access", () => {
    expect(hasAccess(undefined)).toBe(false);
    expect(hasAccess("active")).toBe(true);
  });

  it("formatLimit spells out unlimited", () => {
    expect(formatLimit(10, "Unlimited")).toBe("10");
    expect(formatLimit(Number.POSITIVE_INFINITY, "无限")).toBe("无限");
  });
});

// Trials, per-member pricing and storage limits are tested on plans made for the test, so the
// tests hold whatever values src/config/plans.ts gives the real plans.
const withTrial: Plan = { ...PLANS.pro, trialDays: 14 };
const withoutTrial: Plan = { ...PLANS.pro, trialDays: 0 };
const perMember: Plan = { ...PLANS.business, pricing: "perMember" };
const flat: Plan = { ...PLANS.business, pricing: "flat" };
const withStorage: Plan = { ...PLANS.free, limits: { ...PLANS.free.limits, storageMb: 100 } };

describe("trials", () => {
  it("start for an organization that never subscribed, once", () => {
    expect(trialDaysFor(withTrial, null)).toBe(14);
    expect(trialDaysFor(withTrial, { subscriptionId: null })).toBe(14);
    // Canceled or not, a past subscription means the trial was used.
    expect(trialDaysFor(withTrial, { subscriptionId: "sub_1" })).toBe(0);
    expect(trialDaysFor(withoutTrial, null)).toBe(0);
  });

  describe("with a plan given by hand", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const until = (day: string, plan: PlanId = "pro") => ({
      plan,
      endsAt: new Date(`${day}T23:59:59.999Z`),
    });
    const used = { subscriptionId: "sub_1" };

    it("keep the days left of it, so subscribing early loses none", () => {
      expect(trialDaysFor(withTrial, null, until("2027-01-30"), now)).toBe(61);
      // Also for an organization that subscribed before: these are its given days, not a trial.
      expect(trialDaysFor(withTrial, used, until("2027-01-30"), now)).toBe(61);
      expect(trialDaysFor(withoutTrial, null, until("2027-01-30"), now)).toBe(61);
      // A smaller plan than the one given: it goes on until the same day.
      expect(trialDaysFor(withTrial, null, until("2027-01-30", "business"), now)).toBe(61);
    });

    it("never add up with a trial, or shorten it", () => {
      expect(trialDaysFor(withTrial, null, until("2026-12-03"), now)).toBe(14);
      expect(trialDaysFor(withTrial, used, until("2026-12-03"), now)).toBe(3);
    });

    it("aren't given on a plan above it, or after it ended", () => {
      const higher = { ...PLANS.business, trialDays: 0 };
      expect(trialDaysFor(higher, null, until("2027-01-30"), now)).toBe(0);
      expect(trialDaysFor(withTrial, used, until("2026-11-30"), now)).toBe(0);
    });

    it("stop at the longest free period a provider accepts", () => {
      expect(trialDaysFor(withTrial, null, until("2036-12-01"), now)).toBe(730);
    });
  });

  it("count the days left, rounding up, and stop at zero", () => {
    const now = new Date("2026-10-29T12:00:00Z");
    expect(trialDaysLeft(new Date("2026-11-12T12:00:00Z"), now)).toBe(14);
    expect(trialDaysLeft(new Date("2026-10-30T09:00:00Z"), now)).toBe(1);
    expect(trialDaysLeft(new Date("2026-10-28T12:00:00Z"), now)).toBe(0);
  });
});

describe("paysPreviousProvider", () => {
  const at = (provider: string, status: string | null = "active") => ({ provider, status });

  it("is true while another real provider's subscription runs, a late payment included", () => {
    for (const status of ["active", "trialing", "past_due"]) {
      expect(paysPreviousProvider(at("stripe", status), "paddle")).toBe(true);
    }
    expect(paysPreviousProvider(at("stripe", "canceled"), "paddle")).toBe(false);
    expect(paysPreviousProvider(at("stripe", null), "paddle")).toBe(false);
    expect(paysPreviousProvider(at("stripe"), "stripe")).toBe(false);
    expect(paysPreviousProvider(null, "stripe")).toBe(false);
  });

  it("holds nothing back for the local provider, which charges nobody", () => {
    expect(paysPreviousProvider(at("local"), "stripe")).toBe(false);
    expect(paysPreviousProvider(at("stripe"), "local")).toBe(false);
  });
});

describe("accountAtProvider", () => {
  const local = { provider: "local", customerId: "cus_local_1", subscriptionId: "sub_local_1" };

  it("gives the account to the provider that stored it, and nothing to another one", () => {
    expect(accountAtProvider(local, "local")).toBe(local);
    // Switched to Stripe on the same database: the local IDs never reach Stripe.
    expect(accountAtProvider(local, "stripe")).toBeNull();
    expect(accountAtProvider(null, "stripe")).toBeNull();
    // The trial was still used, whichever provider stored the subscription.
    expect(trialDaysFor(withTrial, local)).toBe(0);
  });
});

describe("billableQuantity", () => {
  it("bills per-member plans for each member and flat plans once", () => {
    expect(billableQuantity(perMember, 7)).toBe(7);
    expect(billableQuantity(flat, 7)).toBe(1);
  });

  it("never bills a per-member plan for fewer than one", () => {
    expect(billableQuantity(perMember, 0)).toBe(1);
  });
});

describe("canStore", () => {
  const MB = 1024 * 1024;

  it("lets a file in while the total stays within the plan's storage", () => {
    expect(canStore(withStorage, 99 * MB, MB)).toBe(true);
    expect(canStore(withStorage, 99 * MB, MB + 1)).toBe(false);
  });
});

describe("blocksDeletion", () => {
  it("only a paid subscription that isn't set to end keeps an organization", () => {
    const paid = { plan: "pro", status: "active", cancelAt: null };
    expect(blocksDeletion(paid)).toBe(true);
    expect(blocksDeletion({ ...paid, status: "trialing" })).toBe(true);
    expect(blocksDeletion({ ...paid, cancelAt: new Date() })).toBe(false);
    expect(blocksDeletion({ ...paid, status: "canceled" })).toBe(false);
    expect(blocksDeletion({ ...paid, plan: "free" })).toBe(false);
    expect(blocksDeletion(null)).toBe(false);
  });
});
