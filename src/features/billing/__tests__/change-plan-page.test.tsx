import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ChangePlanPage from "@/app/[locale]/(app)/settings/billing/change/page";
import en from "@/i18n/messages/en/core.json";

// The page that confirms a plan change, when the payment provider can't price it (an outage, a
// price archived in its dashboard): a message with a way back, not the general error page.

const mocks = vi.hoisted(() => ({
  status: "active",
  readSubscription: vi.fn(),
  preview: vi.fn(),
  reportError: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", async () => {
  const { createFormatter, createTranslator } = await import("next-intl");
  const { default: messages } = await import("@/i18n/messages/en/core.json");
  return {
    getLocale: async () => "en",
    getFormatter: async () => createFormatter({ locale: "en", timeZone: "UTC" }),
    getTranslations: async (namespace: "billing.change") =>
      createTranslator({ locale: "en", messages, namespace }),
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/contact-dialog", () => ({ ContactDialog: () => <p>ask support</p> }));
vi.mock("@/features/billing/actions", () => ({
  openBillingPortal: vi.fn(),
  startCheckout: vi.fn(),
}));
// Async, so it can't render here; its text is covered by e2e/billing.spec.ts.
vi.mock("@/features/billing/components/payment-mode", () => ({
  PaymentMode: () => <p>test or real</p>,
}));
vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/lib/errors", () => ({ reportError: mocks.reportError }));
vi.mock("@/lib/logger", () => ({ createLogger: () => ({ error: mocks.logError }) }));
vi.mock("@/lib/auth/organization", () => ({
  requireOrg: async () => ({ organization: { id: "org-1" }, member: { role: "owner" } }),
}));
vi.mock("@/lib/billing/server", () => ({
  billingProvider: () => ({
    id: "stripe",
    readSubscription: mocks.readSubscription,
    planChange: { preview: mocks.preview, apply: vi.fn() },
  }),
  countMembers: async () => 1,
  getBillingAccount: async () => ({ ...subscription(mocks.status), provider: "stripe" }),
}));

const subscription = (status: string) => ({
  organizationId: "org-1",
  customerId: "cus_1",
  subscriptionId: "sub_1",
  plan: "pro",
  interval: "monthly",
  status,
  currentPeriodEnd: new Date("2027-01-07T00:00:00Z"),
  cancelAt: null,
  quantity: 1,
  trialEnd: null,
});

/** The page's HTML: its content is an async component under Suspense, awaited here. */
async function render(query = { plan: "business", interval: "monthly" }) {
  const props = {
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve(query),
  } as unknown as Parameters<typeof ChangePlanPage>[0];
  const page = ChangePlanPage(props) as ReactElement<{
    children: ReactElement<typeof props, (props: object) => Promise<ReactElement>>;
  }>;
  const content = page.props.children;
  return renderToStaticMarkup(await content.type(content.props));
}

describe("confirming a plan change", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.status = "active";
    mocks.readSubscription.mockResolvedValue(subscription("active"));
  });

  it("prices the change as the provider has the subscription, not as it's stored", async () => {
    // The trial just ended, and the webhook isn't here yet.
    mocks.status = "trialing";
    mocks.preview.mockResolvedValue({
      currency: "USD",
      chargedNow: 1_200,
      creditedNow: 0,
      next: null,
    });
    const html = await render();
    expect(mocks.preview).toHaveBeenCalledWith(expect.objectContaining({ billing: "now" }));
    expect(html).toContain('<input type="hidden" name="confirmed" value="now"/>');
  });

  it("shows the provider's price and the button that makes the change", async () => {
    mocks.preview.mockResolvedValue({
      currency: "USD",
      chargedNow: 1_200,
      creditedNow: 0,
      next: null,
    });
    const html = await render();
    expect(html).toContain("Switch to Business");
    expect(html).toContain("for the rest of this billing period");
    expect(html).toContain("Keep my current plan");
    expect(html).toContain("Confirm and pay $12.00");
    expect(html).toContain("test or real");
    expect(mocks.reportError).not.toHaveBeenCalled();
  });

  it("words another interval of the same plan as that, and what the year's payment covers", async () => {
    mocks.preview.mockResolvedValue({
      currency: "USD",
      chargedNow: 17_500,
      creditedNow: 0,
      next: null,
    });
    const html = await render({ plan: "pro", interval: "yearly" });
    expect(html).toContain("Switch Pro to yearly billing");
    expect(html).toContain("Keep monthly billing");
    expect(html).toContain("a year from today, less the unused part of this month");
    expect(html).not.toContain("Switch to Pro");
    expect(html).not.toContain("rest of this billing period");
  });

  it("asks to resume a canceled subscription first, without a price or a confirmation", async () => {
    mocks.readSubscription.mockResolvedValue({
      ...subscription("active"),
      cancelAt: new Date("2027-01-07T00:00:00Z"),
    });
    const html = await render();
    expect(html).toContain("Your subscription is set to end on January 7, 2027.");
    expect(html).toContain("Manage billing</button>");
    expect(html).toContain("ask support");
    expect(html).not.toContain('name="confirmed"');
    expect(mocks.preview).not.toHaveBeenCalled();
  });

  it("says so, with a way back and nothing to confirm, when there's no price", async () => {
    const outage = new Error("Stripe is unreachable");
    mocks.readSubscription.mockRejectedValue(outage);
    mocks.preview.mockRejectedValue(outage);
    const html = await render();
    expect(html).toContain(en.billing.change.noPrice.replaceAll("'", "&#x27;"));
    expect(html).toContain('<a href="/settings/billing">Keep my current plan</a>');
    expect(html).not.toContain("<form");
    expect(mocks.logError).toHaveBeenCalledWith(
      "the payment provider didn't price a plan change",
      expect.objectContaining({ organizationId: "org-1", error: outage }),
    );
    expect(mocks.reportError).toHaveBeenCalledWith(outage, expect.anything(), expect.anything());
  });
});
