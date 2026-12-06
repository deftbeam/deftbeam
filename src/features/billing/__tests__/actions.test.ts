import { beforeEach, describe, expect, it, vi } from "vitest";

import { openBillingPortal, startCheckout } from "../actions";

// What happens when the payment provider refuses to open its checkout or portal (a price archived
// in its dashboard): back to Billing with a message, and the error reported, not an error page.

const mocks = vi.hoisted(() => ({
  provider: { id: "stripe", createCheckout: vi.fn(), createPortal: vi.fn() },
  account: null as null | Record<string, unknown>,
  reportError: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));
vi.mock("@/lib/auth/organization", () => ({
  requireOrg: vi.fn(),
  requirePermission: async () => ({
    user: { id: "user-1", email: "ada@example.com" },
    organization: { id: "org-1" },
  }),
}));
vi.mock("@/lib/billing/server", () => ({
  billingEnabled: () => true,
  billingProvider: () => mocks.provider,
  countMembers: async () => 1,
  getBillingAccount: async () => mocks.account,
}));
vi.mock("@/features/billing/apply-event", () => ({ applyBillingEvent: vi.fn() }));
vi.mock("@/lib/events/server", () => ({ recordEvent: vi.fn() }));
vi.mock("@/lib/errors", () => ({ reportError: mocks.reportError }));
vi.mock("@/lib/logger", () => ({
  createLogger: () => ({ error: mocks.logError, warn: vi.fn(), info: vi.fn() }),
}));

function checkoutForm() {
  const form = new FormData();
  form.set("plan", "pro");
  form.set("interval", "monthly");
  return form;
}

describe("opening the provider's checkout or portal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.account = null;
  });

  it("goes to the provider's checkout", async () => {
    mocks.provider.createCheckout.mockResolvedValue({ url: "https://checkout.test/cs_1" });
    await expect(startCheckout(checkoutForm())).rejects.toThrow(
      "redirect https://checkout.test/cs_1",
    );
    expect(mocks.reportError).not.toHaveBeenCalled();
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
    await expect(openBillingPortal()).rejects.toThrow(
      "redirect http://localhost:3000/settings/billing?checkout=failed",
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

  it("doesn't open the new provider's portal for the other provider's customer", async () => {
    await expect(openBillingPortal()).rejects.toThrow("redirect /settings/billing");
    expect(mocks.provider.createPortal).not.toHaveBeenCalled();
  });
});
