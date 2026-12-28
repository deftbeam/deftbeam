// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import core from "@/i18n/messages/en/core.json";
import type { PlanId } from "@/lib/billing/plans";

import { PricingPlans } from "../components/pricing-plans";

vi.mock("../actions", () => ({ startCheckout: () => {} }));
// Trials on both paid plans, and a per-member price: the default plans use neither.
vi.mock("@/config/plans", async (original) => {
  const config = await original<typeof import("@/config/plans")>();
  const { pro, business } = config.PLANS;
  return {
    ...config,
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

afterEach(cleanup);

function show(props: { currentPlan?: PlanId; grantedPlan?: PlanId; trialEligible?: boolean }) {
  render(
    <NextIntlClientProvider locale="en" messages={core} timeZone="UTC">
      <PricingPlans
        mode="billing"
        currentPlan={props.currentPlan ?? "free"}
        grantedPlan={props.grantedPlan ?? null}
        currentInterval={props.currentPlan ? "monthly" : null}
        canManage
        trialEligible={props.trialEligible ?? true}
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

  it("still offers a trial of a plan above the one given", () => {
    const { pro, business } = show({ grantedPlan: "pro" });
    expect(isPrimary(pro.getByRole("button", { name: "Subscribe to keep Pro" }))).toBe(true);
    expect(business.getByText("14-day free trial")).toBeDefined();
    expect(business.getByRole("button", { name: "Try Business free for 14 days" })).toBeDefined();
  });

  it("promises no free days once the trial was used", () => {
    const { business } = show({ grantedPlan: "business", trialEligible: false });
    expect(business.getByRole("button", { name: "Subscribe to keep Business" })).toBeDefined();
    expect(business.queryByText(/days free/)).toBeNull();
  });

  it("lets a subscriber switch to the plan given over theirs", () => {
    const { pro, business } = show({
      currentPlan: "pro",
      grantedPlan: "business",
      trialEligible: false,
    });
    expect(pro.getByText("Your subscription")).toBeDefined();
    expect(isPrimary(business.getByRole("button", { name: "Switch to Business" }))).toBe(true);
  });

  it("offers the next plan's trial without a grant", () => {
    const { pro, business } = show({});
    expect(isPrimary(pro.getByRole("button", { name: "Try Pro free for 14 days" }))).toBe(true);
    expect(isPrimary(business.getByRole("button", { name: /Try Business/ }))).toBe(false);
    expect(business.queryByText(/aren't charged/)).toBeNull();
  });
});
