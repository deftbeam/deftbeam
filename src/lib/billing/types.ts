import type { ChangeBilling } from "./internal/plan-change-policy";
import type { Interval, PaidPlanId, SubscriptionPlanId } from "./plans";

/**
 * What was charged for a one-time purchase, after discounts and before tax, in the smallest unit of
 * `currency` (the name says cents; it's yen in JPY). Not always the app's currency: some providers
 * charge people in their own.
 */
export type PaidAmount = { amountCents: number; currency: string };

/** A subscription's current state, as reported by the payment provider. */
export type SubscriptionSnapshot = {
  organizationId: string;
  customerId: string;
  subscriptionId: string;
  /** When it was made, from providers that say: the newer of two is the one that counts. */
  createdAt?: Date;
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
      /** Null when the provider doesn't say; the purchase counts all the same. */
      paid: PaidAmount | null;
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
      /** What was charged before the refund. */
      paid: PaidAmount | null;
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
  /**
   * The price shown, in the smallest unit of `CURRENCY`. The provider's price must be the same
   * one-time amount: checkout refuses to open otherwise (checkPurchasePrice in ./purchase-price).
   */
  priceCents: number;
  /** The provider's one-time price for it, by provider ID ("stripe", ...). */
  priceIds?: Partial<Record<string, string>>;
};

/**
 * A one-off charge added to a subscription's next invoice, such as usage beyond what the plan
 * includes: `quantity` units at `unitAmountCents` each, in the smallest unit of `CURRENCY` like
 * the plans (the name says cents; it's yen in JPY).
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

/** An existing subscription moving to another paid plan or interval. */
export type PlanChangeInput = {
  subscriptionId: string;
  plan: PaidPlanId;
  interval: Interval;
  /** Units of the new plan's price (billableQuantity in ./plans). */
  quantity: number;
  /**
   * How the provider bills it, from decideChange() (./plan-change-policy.ts): the prorated
   * difference charged now, settled on the next invoice, or nothing. A provider never bills a
   * free trial, whatever this says.
   */
  billing: ChangeBilling;
};

/**
 * What a plan change costs, as the provider works it out before anything is charged. Amounts are
 * in the currency's smallest unit (cents for USD), in the currency the customer pays in, which a
 * provider such as Paddle can localize.
 */
export type PlanChangePreview = {
  /** ISO 4217, e.g. "USD". */
  currency: string;
  /** Charged now: the prorated difference for the rest of the period. 0 when nothing is. */
  chargedNow: number;
  /** Credited now, toward later payments (a cheaper plan mid-period). 0 when nothing is. */
  creditedNow: number;
  /** The first regular payment on the new plan, and when; null when the provider can't say. */
  next: { amount: number; date: Date } | null;
};

/** Everything the app needs from a payment provider. Only src/lib/billing implements it. */
export interface BillingProvider {
  /** Its BILLING_PROVIDER value. */
  readonly id: string;
  /**
   * No real money moves: test keys, a sandbox account or the local provider. Pages where people
   * pay say so (PaymentMode in features/billing). When a provider can't tell, it's false: a real
   * charge must never be announced as a test.
   */
  readonly testMode: boolean;
  /**
   * Makes the organization's customer and returns its ID. It's stored before the first checkout
   * opens (`startCheckout`), so every checkout is for the same customer and the provider can see
   * one that's already open or paid. Left out, the first checkout makes the customer.
   */
  createCustomer?(input: { organizationId: string; name: string; email: string }): Promise<string>;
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
   * True when `chargeOnNextInvoice` called twice with one `idempotencyKey` adds the charge once,
   * so a call that failed (a timeout the provider may still have acted on) can be retried. Left
   * out, a failed charge is marked failed for a person to check instead of retried, since a
   * retry could charge the customer twice.
   */
  readonly idempotentCharges?: boolean;
  /**
   * Plan changes made in the app, for providers whose customer portal can't change plans.
   * Without it, plan changes happen in the portal, which shows the price itself. With it,
   * Settings > Billing shows `preview` first and calls `apply` only once the person confirms,
   * so nobody is charged by a single click: the two come together or not at all. After `apply`,
   * the subscription is read back (`readSubscription`) and stored at once; the webhook that
   * follows stores the same state, and stores it on its own when the read-back fails.
   */
  planChange?: {
    /** What the change would charge or credit now, asked of the provider; changes nothing. */
    preview(input: PlanChangeInput): Promise<PlanChangePreview>;
    /**
     * Moves the subscription to the plan and interval now, billed as `billing` says. Never bills a
     * free trial. A change that waits for the person to pay (their bank asks them to confirm)
     * returns the provider's page to do it on; the webhook stores the change once it's paid.
     */
    apply(input: PlanChangeInput): Promise<{ paymentUrl: string } | void>;
  };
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
  /**
   * The subscription's current state, read from the provider's API: what every webhook event is
   * re-read into. Lets a repair re-read a subscription whose stored copy went wrong (a webhook
   * lost to an outage) through the same processing as a webhook (`applyBillingEvent()`).
   * Providers that keep no subscriptions of their own, like the local one, leave it out.
   */
  readSubscription?(subscriptionId: string): Promise<SubscriptionSnapshot>;
  /**
   * The subscription a finished checkout made, read from the provider's API (null while the
   * checkout isn't complete or made none). The checkout's ID comes back in the success URL,
   * which the provider adds (`checkout_id`). Lets the billing page show the plan as soon as the
   * buyer is back, through the same processing as the webhook, which may arrive later.
   */
  readCheckout?(checkoutId: string): Promise<SubscriptionSnapshot | null>;
}

export class WebhookSignatureError extends Error {
  constructor(message = "Invalid webhook signature") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}
