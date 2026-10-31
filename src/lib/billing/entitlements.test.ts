import { describe, expect, it } from "vitest";

import {
  can,
  canStore,
  effectivePlan,
  formatLimit,
  hasAccess,
  trialDaysFor,
  trialDaysLeft,
} from "./entitlements";
import { billableQuantity, PLANS, type Plan } from "./plans";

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

describe("can", () => {
  it("allows usage below the limit and refuses at the limit", () => {
    expect(can(PLANS.free, "projects", 2)).toBe(true);
    expect(can(PLANS.free, "projects", 3)).toBe(false);
    expect(can(PLANS.pro, "projects", 3)).toBe(true);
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
// tests hold whatever values src/lib/billing/plans.ts gives the real plans.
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

  it("count the days left, rounding up, and stop at zero", () => {
    const now = new Date("2026-10-29T12:00:00Z");
    expect(trialDaysLeft(new Date("2026-11-12T12:00:00Z"), now)).toBe(14);
    expect(trialDaysLeft(new Date("2026-10-30T09:00:00Z"), now)).toBe(1);
    expect(trialDaysLeft(new Date("2026-10-28T12:00:00Z"), now)).toBe(0);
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
