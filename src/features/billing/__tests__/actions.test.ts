import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyBillingEvent } from "@/features/billing/apply-event";

import { confirmCheckout, openBillingPortal, startCheckout } from "../actions";

// What happens when the payment provider refuses to open its checkout or portal (a price archived
// in its dashboard): back to Billing with a message, and the error reported, not an error page.

const mocks = vi.hoisted(() => ({
  // planChange and readSubscription only in the plan change tests below.
  provider: { id: "stripe", createCheckout: vi.fn(), createPortal: vi.fn() } as {
    id: string;
    createCheckout: ReturnType<typeof vi.fn>;
    createPortal: ReturnType<typeof vi.fn>;
    planChange?: { preview: ReturnType<typeof vi.fn>; apply: ReturnType<typeof vi.fn> };
    readSubscription?: ReturnType<typeof vi.fn>;
    readCheckout?: ReturnType<typeof vi.fn>;
    createCustomer?: ReturnType<typeof vi.fn>;
  },
  account: null as null | Record<string, unknown>,
  grant: null as null | { plan: string; endsAt: Date },
  storedAccount: null as null | Record<string, unknown>,
  /** Whether the person manages billing in the active organization. */
  allowed: true,
  refresh: vi.fn(),
  reportError: vi.fn(),
  logError: vi.fn(),
  logWarn: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));
vi.mock("@/lib/auth/organization", () => ({
  requireOrg: async () => ({
    user: { id: "user-1", email: "ada@example.com" },
    organization: { id: "org-1", name: "Acme" },
    member: { role: "owner" },
  }),
  requirePermission: async () => {
    if (!mocks.allowed) throw new Error("redirect /dashboard");
    return {
      user: { id: "user-1", email: "ada@example.com" },
      organization: { id: "org-1", name: "Acme" },
    };
  },
}));
vi.mock("@/lib/billing/server", () => ({
  billingEnabled: () => true,
  billingProvider: () => mocks.provider,
  countMembers: async () => 1,
  getBillingAccount: async () => mocks.account,
  getEntitlements: async () => ({ account: mocks.account, grant: mocks.grant }),
  readBillingAccount: async () => mocks.storedAccount,
}));
vi.mock("@/features/billing/apply-event", () => ({ applyBillingEvent: vi.fn() }));
vi.mock("@/lib/events/server", () => ({ recordEvent: vi.fn() }));
vi.mock("@/lib/errors", () => ({ reportError: mocks.reportError }));
vi.mock("@/lib/logger", () => ({
  createLogger: () => ({ error: mocks.logError, warn: mocks.logWarn, info: vi.fn() }),
}));

function checkoutForm() {
  const form = new FormData();
  form.set("plan", "pro");
  form.set("interval", "monthly");
  form.set("shownOrganizationId", "org-1");
  return form;
}

describe("opening the provider's checkout or portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.account = null;
  });

  it("opens neither from a tab that still shows another organization", async () => {
    mocks.account = { provider: "stripe", customerId: "cus_1" };
    const switched = "redirect http://localhost:3000/settings/billing?switched=1";
    const other = checkoutForm();
    other.set("shownOrganizationId", "org-2");
    const unsaid = checkoutForm();
    unsaid.delete("shownOrganizationId");
    await expect(startCheckout(other)).rejects.toThrow(switched);
    await expect(startCheckout(unsaid)).rejects.toThrow(switched);
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
    await expect(openBillingPortal("org-2")).rejects.toThrow(switched);
    expect(mocks.provider.createCheckout).not.toHaveBeenCalled();
    expect(mocks.provider.createPortal).not.toHaveBeenCalled();
  });

  it("says so too to someone who doesn't manage billing in the organization switched to", async () => {
    const switched = "redirect http://localhost:3000/settings/billing?switched=1";
    const other = checkoutForm();
    other.set("shownOrganizationId", "org-2");
    mocks.allowed = false;
    try {
      await expect(startCheckout(other)).rejects.toThrow(switched);
      await expect(openBillingPortal("org-2")).rejects.toThrow(switched);
      await expect(startCheckout(checkoutForm())).rejects.toThrow("redirect /dashboard");
    } finally {
      mocks.allowed = true;
    }
  });

  it("goes to the provider's checkout", async () => {
    mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_1" });
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect https://checkout.test/cs_1",
    );
    expect(mocks.reportError).not.toHaveBeenCalled();
  });

  it("keeps the days left of a plan given by hand free", async () => {
    mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_1" });
    mocks.grant = { plan: "pro", endsAt: new Date(Date.now() + 59.5 * 86_400_000) };
    try {
      await expect(startCheckout(checkoutForm())).rejects.toThrow("redirect");
    } finally {
      mocks.grant = null;
    }
    expect(mocks.provider.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ trialDays: 60 }),
    );
  });

  describe("where the provider makes customers", () => {
    beforeEach(() => {
      mocks.provider.createCustomer = vi.fn().mockResolvedValue("cus_mine");
      mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_1" });
    });
    afterEach(() => {
      delete mocks.provider.createCustomer;
    });
    const customerSent = () => mocks.provider.createCheckout.mock.lastCall?.[0].customerId;

    it("stores a customer before the first checkout, and uses the one stored first", async () => {
      // Someone else's checkout stored theirs a moment earlier.
      mocks.storedAccount = { provider: "stripe", customerId: "cus_first" };
      await expect(startCheckout(checkoutForm())).rejects.toThrow("redirect https://checkout");
      expect(applyBillingEvent).toHaveBeenCalledWith(
        {
          id: "customer_cus_mine",
          type: "checkout.completed",
          organizationId: "org-1",
          customerId: "cus_mine",
        },
        "stripe",
      );
      expect(customerSent()).toBe("cus_first");
    });

    it("makes none when the organization has one", async () => {
      mocks.account = { provider: "stripe", customerId: "cus_1", status: null };
      await expect(startCheckout(checkoutForm())).rejects.toThrow("redirect https://checkout");
      expect(mocks.provider.createCustomer).not.toHaveBeenCalled();
      expect(customerSent()).toBe("cus_1");
    });
  });

  it("comes back to Billing with a message when the provider refuses, and reports it", async () => {
    const refused = new Error("Price price_1 is not available because its product is not active.");
    mocks.provider.createCheckout.mockRejectedValue(refused);
    // Before, this was the provider's error on an error page.
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing?checkout=failed",
    );
    expect(mocks.reportError).toHaveBeenCalledWith(
      refused,
      expect.objectContaining({ source: "request" }),
      expect.anything(),
    );
    expect(mocks.logError).toHaveBeenCalledWith(
      "the payment provider didn't open its checkout",
      expect.objectContaining({ organizationId: "org-1", error: refused }),
    );
  });

  it("does the same for the customer portal", async () => {
    mocks.account = { provider: "stripe", customerId: "cus_1", status: "active" };
    mocks.provider.createPortal.mockRejectedValue(new Error("No configuration provided"));
    await expect(openBillingPortal("org-1")).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing?opening=portal&checkout=failed",
    );
    expect(mocks.reportError).toHaveBeenCalledTimes(1);
  });
});

// BILLING_PROVIDER switched (the local provider in development, then Stripe on the same
// database): the account the local provider stored has IDs Stripe has never seen.
describe("after switching providers", () => {
  const localAccount = {
    provider: "local",
    customerId: "cus_local_1",
    subscriptionId: "sub_local_1",
    status: "active",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.account = localAccount;
  });

  it("starts a new checkout without the other provider's customer", async () => {
    mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_2" });
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect https://checkout.test/cs_2",
    );
    expect(mocks.provider.createPortal).not.toHaveBeenCalled();
    expect(mocks.provider.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: null }),
    );
  });

  it("sells nothing on top of a subscription still paid at the previous provider", async () => {
    mocks.account = { ...localAccount, provider: "paddle" };
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing",
    );
    expect(mocks.provider.createCheckout).not.toHaveBeenCalled();

    // Once it's marked canceled, they can subscribe here.
    mocks.account = { ...localAccount, provider: "paddle", status: "canceled" };
    mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_3" });
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect https://checkout.test/cs_3",
    );
  });

  it("doesn't open the new provider's portal for the other provider's customer", async () => {
    await expect(openBillingPortal("org-1")).rejects.toThrow("redirect /settings/billing");
    expect(mocks.provider.createPortal).not.toHaveBeenCalled();
  });
});

// A plan change made in the app (monthly to yearly here) is stored from the provider's state at
// once, like the return from checkout, instead of only when the webhook arrives: a late or lost
// webhook (or no `stripe listen` locally) left Billing on the old plan after Stripe had changed it.
describe("after a plan change made in the app", () => {
  const changed = {
    organizationId: "org-1",
    customerId: "cus_1",
    subscriptionId: "sub_1",
    plan: "pro",
    interval: "yearly",
    status: "active",
    currentPeriodEnd: new Date("2027-12-07T00:00:00Z"),
    cancelAt: null,
    quantity: 1,
    trialEnd: null,
  };
  const apply = vi.fn();
  const readSubscription = vi.fn();
  /** The subscription at the provider before the change. */
  const before = {
    ...changed,
    interval: "monthly",
    currentPeriodEnd: new Date("2027-01-07T00:00:00Z"),
  };

  function yearlyForm() {
    const form = new FormData();
    form.set("plan", "pro");
    form.set("interval", "yearly");
    form.set("confirmed", "now");
    form.set("shownOrganizationId", "org-1");
    return form;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.account = {
      ...before,
      provider: "stripe",
    };
    readSubscription.mockReset().mockResolvedValueOnce(before);
    mocks.provider.planChange = { preview: vi.fn(), apply };
    mocks.provider.readSubscription = readSubscription;
  });

  afterEach(() => {
    delete mocks.provider.planChange;
    delete mocks.provider.readSubscription;
  });

  it("reads the subscription back and stores it before showing Billing", async () => {
    readSubscription.mockResolvedValue(changed);
    await expect(startCheckout(yearlyForm())).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing?changed=pro&interval=yearly",
    );
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: "sub_1", plan: "pro", interval: "yearly" }),
    );
    expect(readSubscription).toHaveBeenCalledWith("sub_1");
    expect(applyBillingEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.stringMatching(/^change_sub_1_\d+$/),
        type: "subscription.changed",
        subscription: changed,
      }),
      "stripe",
    );
  });

  it("still shows Billing, waiting for the webhook, when the read fails", async () => {
    readSubscription.mockRejectedValue(new Error("Stripe is unreachable"));
    await expect(startCheckout(yearlyForm())).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing?changed=pro&interval=yearly",
    );
    expect(applyBillingEvent).not.toHaveBeenCalled();
  });

  it("never stores a subscription the provider says belongs to another organization", async () => {
    readSubscription.mockResolvedValue({ ...changed, organizationId: "org-2" });
    await expect(startCheckout(yearlyForm())).rejects.toThrow("changed=pro&interval=yearly");
    expect(applyBillingEvent).not.toHaveBeenCalled();
  });

  it("sends the person to pay when the change waits for it, storing nothing yet", async () => {
    apply.mockResolvedValueOnce({ paymentUrl: "https://invoice.stripe.test/in_1" });
    await expect(startCheckout(yearlyForm())).rejects.toThrow(
      "redirect https://invoice.stripe.test/in_1",
    );
    expect(readSubscription).toHaveBeenCalledTimes(1);
    expect(applyBillingEvent).not.toHaveBeenCalled();
  });

  it("reads nothing back when the change failed at the provider", async () => {
    apply.mockRejectedValueOnce(new Error("Your card was declined."));
    await expect(startCheckout(yearlyForm())).rejects.toThrow("failed=1");
    expect(readSubscription).toHaveBeenCalledTimes(1);
    expect(applyBillingEvent).not.toHaveBeenCalled();
  });

  it("charges nothing when the subscription was canceled meanwhile", async () => {
    // Canceled at the provider after the price was shown; the stored copy doesn't say so yet.
    readSubscription
      .mockReset()
      .mockResolvedValue({ ...before, cancelAt: before.currentPeriodEnd });
    await expect(startCheckout(yearlyForm())).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing/change?plan=pro&interval=yearly",
    );
    expect(apply).not.toHaveBeenCalled();
  });

  // The trial ended at the provider and the webhook isn't here yet.
  describe("just after a free trial ended", () => {
    const changePage =
      "redirect http://localhost:3000/settings/billing/change?plan=pro&interval=yearly";

    beforeEach(() => {
      mocks.account = { ...before, provider: "stripe", status: "trialing" };
    });

    it("bills the change by the subscription's status at the provider", async () => {
      readSubscription.mockResolvedValue(changed);
      await expect(startCheckout(yearlyForm())).rejects.toThrow("changed=pro&interval=yearly");
      expect(apply).toHaveBeenCalledWith(expect.objectContaining({ billing: "now" }));
    });

    it("shows the price first when it was confirmed as free", async () => {
      const form = yearlyForm();
      form.set("confirmed", "none");
      await expect(startCheckout(form)).rejects.toThrow(changePage);
      expect(apply).not.toHaveBeenCalled();
    });

    it("changes nothing when the provider can't be asked", async () => {
      readSubscription.mockReset().mockRejectedValue(new Error("Stripe is unreachable"));
      const form = yearlyForm();
      form.set("confirmed", "none");
      await expect(startCheckout(form)).rejects.toThrow(changePage);
      expect(apply).not.toHaveBeenCalled();
    });
  });
});

describe("coming back from checkout", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    delete mocks.provider.readCheckout;
  });

  it("keeps waiting for the webhook when what it read couldn't be stored", async () => {
    mocks.provider.readCheckout = vi.fn().mockResolvedValue({ organizationId: "org-1" });
    vi.mocked(applyBillingEvent).mockRejectedValueOnce(new Error("Stripe is unreachable"));
    expect(await confirmCheckout("cs_1")).toBe(false);
  });

  it("logs why the checkout couldn't be read, and keeps waiting for the webhook", async () => {
    const unreachable = new Error("connect ETIMEDOUT");
    mocks.provider.readCheckout = vi.fn().mockRejectedValue(unreachable);
    expect(await confirmCheckout("cs_1")).toBe(false);
    expect(applyBillingEvent).not.toHaveBeenCalled();
    expect(mocks.logWarn).toHaveBeenCalledWith(
      "reading the checkout back failed, waiting for the webhook",
      { organizationId: "org-1", checkoutId: "cs_1", error: unreachable },
    );
  });
});
