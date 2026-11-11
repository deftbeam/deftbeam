import type { Interval, PaidPlanId, SubscriptionPlanId } from "./plans";

/** A subscription's current state, as reported by the payment provider. */
export type SubscriptionSnapshot = {
  organizationId: string;
  customerId: string;
  subscriptionId: string;
  plan: SubscriptionPlanId;
  interval: Interval;
  /** The provider's status: active, trialing, past_due, canceled, incomplete, unpaid, ... */
  status: string;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
  /** Units of the plan's price: the member count on per-member plans, 1 otherwise. */
  quantity: number;
  /** When the free trial ends (or ended); null for a subscription that never had one. */
  trialEnd: Date | null;
};

/**
 * A webhook event translated into the few things the app cares about. Each provider maps its
 * own event types onto these, so the processing code never sees provider-specific shapes.
 */
export type BillingEvent = { id: string } & (
  | { type: "subscription.changed"; subscription: SubscriptionSnapshot }
  | { type: "checkout.completed"; organizationId: string; customerId: string }
  | { type: "payment.failed"; organizationId: string }
  | {
      type: "purchase.completed";
      /**
       * The provider's ID for the purchase (Stripe's checkout session). Several events can
       * report one purchase, so it's recorded once per purchase ID, not per event.
       */
      purchaseId: string;
      organizationId: string;
      /** Set when the provider created or used a customer for the purchase. */
      customerId: string | null;
      product: string;
      units: number;
    }
  | {
      /**
       * A one-time purchase was refunded in full or lost a chargeback, read back from the
       * provider. What it gave is taken back. Partial refunds (goodwill) and disputes still open
       * or won stay "ignored"; a refunded subscription payment shows in its subscription events.
       */
      type: "purchase.refunded";
      purchaseId: string;
      organizationId: string;
      /** The purchase's product and units, so a refund that arrives before its purchase wins. */
      product: string;
      units: number;
      reason: "refund" | "chargeback";
    }
  | { type: "ignored"; providerType: string }
);

/**
 * Something an organization buys once, outside its subscription, such as a pack of credits.
 * `units` is what the purchase grants; the feature that sells it decides what a unit is.
 */
export type PurchaseProduct = {
  id: string;
  units: number;
  /** The display price in cents, as on the subscription plans; the provider's price is billed. */
  priceCents: number;
  /** The provider's one-time price for it, by provider ID ("stripe", ...). */
  priceIds?: Partial<Record<string, string>>;
};

/**
 * A one-off charge added to a subscription's next invoice, such as usage beyond what the plan
 * includes: `quantity` units at `unitAmountCents` each (USD, like the plans).
 */
export type InvoiceCharge = {
  subscriptionId: string;
  customerId: string;
  /** Shown on the invoice. */
  description: string;
  quantity: number;
  unitAmountCents: number;
  /** For providers that charge catalog prices only: the price of one unit, by provider ID. */
  priceIds?: Partial<Record<string, string>>;
  /** Sending the same charge again with this key adds it once, where the provider supports it. */
  idempotencyKey: string;
};

export type PurchaseCheckoutInput = {
  organizationId: string;
  email: string;
  customerId: string | null;
  product: PurchaseProduct;
  locale: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutInput = {
  organizationId: string;
  email: string;
  /** Reuse the organization's existing customer so its history stays in one place. */
  customerId: string | null;
  plan: PaidPlanId;
  interval: Interval;
  /** Units of the plan's price (billableQuantity in ./plans). */
  quantity: number;
  /** Free days before the first payment (trialDaysFor in ./entitlements); 0 for no trial. */
  trialDays: number;
  /** The app's language ("en", "zh", ...), for checkout pages that can show it. */
  locale: string;
  successUrl: string;
  cancelUrl: string;
};

/** Everything the app needs from a payment provider. Only src/lib/billing implements it. */
export interface BillingProvider {
  /** Its BILLING_PROVIDER value. */
  readonly id: string;
  createCheckout(input: CheckoutInput): Promise<{ url: string }>;
  /**
   * Sends the organization to pay once for a product (see PurchaseProduct). The provider's
   * webhook then reports `purchase.completed`, which records the purchase; nothing is granted
   * from the success redirect. Providers without one-time payments leave it out.
   */
  createPurchaseCheckout?(input: PurchaseCheckoutInput): Promise<{ url: string }>;
  /**
   * Adds a one-off charge to the subscription's next invoice (see InvoiceCharge). The caller
   * records what it charged, so it doesn't charge twice.
   */
  chargeOnNextInvoice?(charge: InvoiceCharge): Promise<void>;
  /**
   * Moves an existing subscription to another plan or interval, for providers whose customer
   * portal can't. Without it, plan changes happen in the portal. The webhook that
   * follows updates the stored plan, as for every other change.
   */
  changePlan?(input: {
    subscriptionId: string;
    plan: PaidPlanId;
    interval: Interval;
    quantity: number;
  }): Promise<void>;
  /**
   * Sets how many units of its price a subscription pays for (per-member plans), prorated by the
   * provider. The webhook that follows stores the new quantity.
   */
  updateQuantity(input: { subscription: SubscriptionSnapshot; quantity: number }): Promise<void>;
  createPortal(input: { organizationId: string; customerId: string; returnUrl: string }): Promise<{
    url: string;
  }>;
  /** Verifies the signature and translates the event. Throws WebhookSignatureError if forged. */
  parseWebhook(rawBody: string, headers: Headers): Promise<BillingEvent>;
}

export class WebhookSignatureError extends Error {
  constructor(message = "Invalid webhook signature") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}
