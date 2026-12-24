import { WebhookSignatureError, type BillingProvider } from "./types";

/**
 * BILLING_PROVIDER=none: no payments, so every organization stays on the Free plan. For a fresh
 * deploy before Stripe (or another provider) is set up. The billing page offers no checkout
 * (billingEnabled() in ./server), so these are only reached by a forged request.
 */
export function createNoBilling(): BillingProvider {
  const notSetUp = () => {
    throw new Error("Billing isn't set up (BILLING_PROVIDER=none)");
  };
  return {
    id: "none",
    testMode: false,
    createCheckout: notSetUp,
    updateQuantity: notSetUp,
    createPortal: notSetUp,
    // Nothing can be signed for a provider that doesn't exist, so every event is refused.
    parseWebhook: async () => {
      throw new WebhookSignatureError("Billing isn't set up (BILLING_PROVIDER=none)");
    },
  };
}
