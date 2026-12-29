// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";
import { type PlanId, PLANS } from "@/lib/billing/plans";

import { PricingPlans } from "../components/pricing-plans";

const salesPlans = vi.hoisted(() => [] as string[]);
vi.mock("../actions", () => ({ startCheckout: () => {} }));
// Trials on both paid plans, and a per-member price: the default plans use neither.
vi.mock("@/config/plans", async (original) => {
  const config = await original<typeof import("@/config/plans")>();
  const { pro, business } = config.PLANS;
  return {
    ...config,
    SALES_PLAN_IDS: salesPlans,
    PLANS: {
      ...config.PLANS,
      pro: { ...pro, trialDays: 14 },
      business: {
        ...business,
        trialDays: 14,
        pricing: "perMember",
        price: { monthly: 1200, yearly: 12000 },
      },
    },
  };
});

afterEach(() => {
  cleanup();
  salesPlans.length = 0;
});

const days = (count: number) =>
  Object.fromEntries(Object.keys(PLANS).map((id) => [id, count])) as Record<PlanId, number>;
const TRIALS = { ...days(14), free: 0 };
const NONE = days(0);

function show(props: {
  currentPlan?: PlanId;
  grantedPlan?: PlanId;
  freeDays?: Record<PlanId, number>;
}) {
  render(
    <NextIntlClientProvider locale="en" messages={core} timeZone="UTC">
      <PricingPlans
        mode="billing"
        currentPlan={props.currentPlan ?? "free"}
        grantedPlan={props.grantedPlan ?? null}
        currentInterval={props.currentPlan ? "monthly" : null}
        canManage
        freeDays={props.freeDays ?? TRIALS}
        members={33}
      />
    </NextIntlClientProvider>,
  );
  const card = (plan: string) => within(screen.getByRole("region", { name: `${plan} plan` }));
  return { pro: card("Pro"), business: card("Business") };
}

const isPrimary = (button: HTMLElement) => /\bbg-cta\b/.test(button.className);

describe("the plan cards in Settings > Billing", () => {
  it("offers to keep a plan given by hand, never a trial of it", () => {
    const { pro, business } = show({ grantedPlan: "business" });
    expect(business.getByText("Current plan (granted)")).toBeDefined();
    expect(business.getByText(/You aren't charged for this plan now/)).toBeDefined();
    expect(business.getByTestId("total-business").textContent).toBe(
      "$396 a month for your 33 members",
    );
    expect(isPrimary(business.getByRole("button", { name: "Subscribe to keep Business" }))).toBe(
      true,
    );
    // The smaller plan is no step up from what they have.
    expect(isPrimary(pro.getByRole("button", { name: "Subscribe to Pro" }))).toBe(false);
    for (const card of [pro, business]) {
      expect(card.getByText("First 14 days free")).toBeDefined();
      expect(card.queryByText(/trial/i)).toBeNull();
    }
  });

  it("says how many of the given plan's days stay free, and none on the Free card", () => {
    const { pro, business } = show({
      grantedPlan: "business",
      freeDays: days(60),
    });
    expect(pro.getByText("First 60 days free")).toBeDefined();
    expect(business.getByText("First 60 days free")).toBeDefined();
    const free = within(screen.getByRole("region", { name: "Free plan" }));
    expect(free.queryByText(/days free/)).toBeNull();
  });

  it("still offers a trial of a plan above the one given", () => {
    const { pro, business } = show({ grantedPlan: "pro" });
    expect(isPrimary(pro.getByRole("button", { name: "Subscribe to keep Pro" }))).toBe(true);
    expect(business.getByText("14-day free trial")).toBeDefined();
    expect(business.getByRole("button", { name: "Try Business free for 14 days" })).toBeDefined();
  });

  it("promises no free days once the trial was used", () => {
    const { business } = show({ grantedPlan: "business", freeDays: NONE });
    expect(business.getByRole("button", { name: "Subscribe to keep Business" })).toBeDefined();
    expect(business.queryByText(/days free/)).toBeNull();
  });

  it("lets a subscriber switch to the plan given over theirs", () => {
    const { pro, business } = show({
      currentPlan: "pro",
      grantedPlan: "business",
      freeDays: NONE,
    });
    expect(pro.getByText("Your subscription")).toBeDefined();
    expect(isPrimary(business.getByRole("button", { name: "Switch to Business" }))).toBe(true);
  });

  it("lets a subscriber switch the interval while a higher plan is given", () => {
    const { pro } = show({ currentPlan: "pro", grantedPlan: "business", freeDays: NONE });
    expect(pro.queryByRole("button")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Yearly/ }));
    expect(pro.getByRole("button", { name: "Switch to yearly billing" })).toBeDefined();
  });

  // Checkout refuses a plan only sales sell, also one with a price in src/config/plans.ts.
  it("offers only sales for a plan they sell, whatever its price and trial", () => {
    salesPlans.push("business");
    for (const props of [{}, { grantedPlan: "business" as const }]) {
      const { business } = show(props);
      const names = business.getAllByRole("button").map((button) => button.textContent);
      expect(names).toEqual(["Contact sales"]);
      expect(business.queryByTestId("total-business")).toBeNull();
      expect(business.queryByText(/aren't charged|free/)).toBeNull();
      cleanup();
    }
  });

  // Their plans usually have no price; one that has it shows none, so it changes no other text.
  it("marks a subscription to a plan sales sell, and leaves its price out of the yearly offer", () => {
    const { pro, business } = PLANS;
    const prices = [pro.price, business.price];
    try {
      salesPlans.push("pro");
      pro.price = null;
      const cards = show({ currentPlan: "pro", grantedPlan: "business", freeDays: NONE });
      expect(cards.pro.getByText("Your subscription")).toBeDefined();
      cleanup();

      pro.price = { monthly: 1900, yearly: 22800 };
      show({});
      expect(screen.getByRole("radio", { name: "Yearly (2 months free)" })).toBeDefined();
    } finally {
      [pro.price, business.price] = prices as [typeof pro.price, typeof business.price];
    }
  });

  it("offers the next plan's trial without a grant", () => {
    const { pro, business } = show({});
    expect(isPrimary(pro.getByRole("button", { name: "Try Pro free for 14 days" }))).toBe(true);
    expect(isPrimary(business.getByRole("button", { name: /Try Business/ }))).toBe(false);
    expect(business.queryByText(/aren't charged/)).toBeNull();
  });
});
