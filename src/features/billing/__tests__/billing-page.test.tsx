import type { ReactElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import BillingPage from "@/app/[locale]/(app)/settings/billing/page";
import { PLANS, type PlanId } from "@/lib/billing/plans";

// What the page says after a checkout or a plan change while a plan given by hand, higher than the
// subscription's, is the one in use: the subscription's own plan is what changed, so waiting for
// the plan in use to change would never end.

const mocks = vi.hoisted(() => ({
  entitlements: {} as Record<string, unknown>,
  salesPlans: [] as string[],
  role: "member",
  projects: 0,
  providerId: "local",
  cards: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", async () => {
  const { createFormatter, createTranslator } = await import("next-intl");
  const { default: messages } = await import("@/i18n/messages/en/core.json");
  return {
    getFormatter: async () => createFormatter({ locale: "en", timeZone: "UTC" }),
    getTranslations: async (namespace?: "billing") =>
      createTranslator({ locale: "en", messages, namespace }),
  };
});
vi.mock("@/components/contact-dialog", () => ({ ContactDialog: () => <p>ask support</p> }));
vi.mock("@/features/billing/components/portal-link", () => ({ PortalLink: () => <p>portal</p> }));
vi.mock("@/features/billing/components/checkout-pending", () => ({
  CheckoutPending: () => <p>still waiting</p>,
}));
vi.mock("@/features/billing/components/payment-mode", () => ({
  PaymentMode: () => <p>test or real</p>,
}));
vi.mock("@/features/billing/components/pricing-plans", () => ({
  PricingPlans: (props: Record<string, unknown>) => {
    mocks.cards = props;
    return null;
  },
}));
vi.mock("@/config/plans", async (original) => ({
  ...(await original<typeof import("@/config/plans")>()),
  SALES_PLAN_IDS: mocks.salesPlans,
}));
vi.mock("@/features/extensions", () => ({ billingNotices: [], billingUsage: [] }));
vi.mock("@/features/projects/queries", () => ({ countProjects: async () => mocks.projects }));
vi.mock("@/lib/auth/organization", () => ({
  requireOrg: async () => ({ organization: { id: "org-1" }, member: { role: mocks.role } }),
}));
vi.mock("@/lib/billing/server", () => ({
  billingEnabled: () => true,
  billingProvider: () => ({ id: mocks.providerId }),
  countMembers: async () => 1,
  countSeats: async () => 1,
  getEntitlements: async () => mocks.entitlements,
}));

const subscription = (plan: PlanId, status = "active") => ({
  plan,
  status,
  provider: "local",
  interval: "monthly",
  currentPeriodEnd: null,
  cancelAt: null,
  quantity: 1,
  trialEnd: null,
});

async function render(query: Record<string, string>) {
  const props = {
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve(query),
  } as unknown as Parameters<typeof BillingPage>[0];
  const page = BillingPage(props) as ReactElement<{
    children: ReactElement<typeof props, (props: object) => Promise<ReactElement>>;
  }>;
  const content = page.props.children;
  const stream = await renderToReadableStream(await content.type(content.props));
  await stream.allReady;
  return (await new Response(stream).text()).replaceAll("<!-- -->", "");
}

describe("with a higher plan given by hand", () => {
  beforeEach(() => {
    mocks.entitlements = {
      plan: PLANS.business,
      account: subscription("pro"),
      grant: { plan: "business", endsAt: new Date("2027-06-30T23:59:59Z") },
    };
  });

  it("thanks for the subscription just bought", async () => {
    const html = await render({ checkout: "success" });
    expect(html).toContain("Your subscription is now Pro, billed monthly.");
    // The plan in use is the one given.
    expect(html).not.toContain("on the Pro plan");
    expect(html).not.toContain("still waiting");
  });

  it("confirms a plan or interval change", async () => {
    const html = await render({ changed: "pro", interval: "monthly" });
    expect(html).toContain("Your subscription is now Pro, billed monthly.");
    expect(html).not.toContain("on the Pro plan");
    expect(html).not.toContain("still waiting");
  });

  it("keeps the subscription's interval, so it can still be switched", async () => {
    mocks.entitlements.account = { ...subscription("pro"), interval: "yearly" };
    await render({});
    expect(mocks.cards).toMatchObject({ currentPlan: "pro", currentInterval: "yearly" });
    mocks.entitlements.account = subscription("pro", "canceled");
    await render({});
    expect(mocks.cards).toMatchObject({ currentPlan: "free", currentInterval: null });
  });

  it("says when a canceled subscription underneath ends", async () => {
    expect(await render({})).not.toContain("subscription ends");
    const cancelAt = new Date("2027-02-10T12:00:00Z");
    mocks.entitlements.account = { ...subscription("pro"), cancelAt };
    const html = await render({});
    expect(html).toContain("given this plan until June 30, 2027.");
    expect(html).toContain("Your Pro subscription ends on February 10, 2027.");
  });

  it("says when the first payment is taken of a trial underneath, unless it's canceled", async () => {
    const trial = {
      ...subscription("pro", "trialing"),
      trialEnd: new Date("2099-01-20T12:00:00Z"),
    };
    mocks.entitlements.account = trial;
    expect(await render({})).toContain(
      "Your Pro subscription is free until January 20, 2099, when the first payment is taken.",
    );
    mocks.entitlements.account = { ...trial, cancelAt: trial.trialEnd };
    const html = await render({});
    expect(html).toContain("Your Pro subscription ends on January 20, 2099.");
    expect(html).not.toContain("first payment");
    // The provider's update is late, or refused since BILLING_PROVIDER was switched.
    mocks.entitlements.account = { ...trial, trialEnd: new Date("2026-01-20T12:00:00Z") };
    expect(await render({})).not.toContain("first payment");
  });

  it("shows how many members a per-member subscription underneath is billed for", async () => {
    expect(await render({})).not.toContain("billed-members");
    const { pricing } = PLANS.pro;
    PLANS.pro.pricing = "perMember";
    try {
      mocks.entitlements.account = { ...subscription("pro"), quantity: 7 };
      expect(await render({})).toMatch(/data-testid="billed-members"[^>]*>7 members</);
    } finally {
      PLANS.pro.pricing = pricing;
    }
  });

  it("says how to keep the plan to those who can, by sales for a plan only they sell", async () => {
    const hint = /To keep it after that, (subscribe to it|contact sales) below/;
    try {
      expect(await render({})).not.toMatch(hint);
      mocks.role = "owner";
      expect((await render({})).match(hint)?.[1]).toBe("subscribe to it");
      // Paid underneath: switching to it is a plan change, which starts no free days.
      expect(mocks.cards).toMatchObject({ freeDays: { pro: 0, business: 0 } });
      mocks.entitlements.account = null;
      mocks.entitlements.grant = {
        plan: "business",
        endsAt: new Date(Date.now() + 29.5 * 86_400_000),
      };
      expect(await render({})).toContain(
        "your first payment is taken only when these free days end",
      );
      expect(mocks.cards).toMatchObject({ freeDays: { pro: 30, business: 30 } });
      mocks.salesPlans.push("business");
      expect((await render({})).match(hint)?.[1]).toBe("contact sales");
    } finally {
      mocks.role = "member";
      mocks.salesPlans.length = 0;
    }
  });

  it("waits while the change isn't stored yet", async () => {
    expect(await render({ changed: "pro", interval: "yearly" })).toContain("still waiting");
    mocks.entitlements.account = subscription("pro", "canceled");
    expect(await render({ checkout: "success" })).toContain("still waiting");
  });
});

describe("with a subscription at the provider used before", () => {
  beforeEach(() => {
    mocks.providerId = "stripe";
    mocks.entitlements = {
      plan: PLANS.pro,
      account: { ...subscription("pro"), provider: "paddle" },
      grant: null,
    };
  });
  afterEach(() => {
    mocks.providerId = "local";
    mocks.role = "member";
  });

  it("sends those who manage billing to support, and offers no plan or interval", async () => {
    mocks.role = "owner";
    const html = await render({});
    expect(html).toContain("Your subscription is with our previous payment provider");
    expect(html).toContain("ask support");
    expect(html).not.toContain("test or real");
    expect(mocks.cards).toMatchObject({ currentPlan: "pro", canManage: false });

    mocks.role = "member";
    expect(await render({})).not.toContain("previous payment provider");
  });

  it("offers the plans again once it's marked canceled", async () => {
    mocks.role = "owner";
    mocks.entitlements = {
      plan: PLANS.free,
      account: { ...subscription("pro", "canceled"), provider: "paddle" },
      grant: null,
    };
    const html = await render({});
    expect(html).not.toContain("previous payment provider");
    expect(html).toContain("test or real");
    expect(mocks.cards).toMatchObject({ currentPlan: "free", canManage: true });
  });
});

it("tells a portal that didn't open from a checkout", async () => {
  mocks.entitlements = { plan: PLANS.free, account: null, grant: null };
  expect(await render({ checkout: "failed" })).toContain("nothing was charged");
  const html = await render({ checkout: "failed", opening: "portal" });
  expect(html).toContain("The payment provider&#x27;s page couldn&#x27;t open.");
  expect(html).not.toContain("nothing was charged");
});

it("without one, waits until the subscription shows", async () => {
  mocks.entitlements = { plan: PLANS.free, account: null, grant: null };
  expect(await render({ checkout: "success" })).toContain("still waiting");
  mocks.entitlements = { plan: PLANS.pro, account: subscription("pro"), grant: null };
  // The apostrophe is escaped in the HTML.
  expect(await render({ checkout: "success" })).toContain("re on the Pro plan. Thanks!");
  expect(await render({ changed: "pro", interval: "monthly" })).toContain(
    "re now on the Pro plan, billed monthly.",
  );
});
