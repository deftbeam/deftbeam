import type Stripe from "stripe";

import { createLogger } from "@/lib/logger";

import { hasAccess } from "../entitlements";
import {
  planForPrice,
  planForProduct,
  PRODUCT_PLAN_KEY,
  salesPlanForPrice,
  type PriceIds,
  type SalesPrices,
} from "../internal/price-ids";
import type { ChangeBilling } from "../internal/plan-change-policy";
import { CURRENCY } from "../plans";
import { checkPurchasePrice, paidAmount } from "../purchase-price";
import {
  WebhookSignatureError,
  type BillingEvent,
  type BillingProvider,
  type PlanChangeInput,
  type PlanChangePreview,
  type SubscriptionSnapshot,
} from "../types";

const log = createLogger("billing");

/** Stripe gives a related object as its ID, or whole when it was asked to expand it. */
const idOf = (object: string | { id: string }) => (typeof object === "string" ? object : object.id);

/**
 * Stripe's refusal of a checkout's price (archived, under an archived product, from another
 * account), with what to do about it: alone, Stripe's message names the price but not the
 * variable or the fix. Other errors pass through unchanged. `lookup` is a request for the price
 * itself, which can only be refused because of the price; a checkout can also be refused for its
 * other fields.
 */
export function explainPriceRefusal(error: unknown, price: string, lookup = false): unknown {
  const { type, param, message } = (error ?? {}) as {
    type?: string;
    param?: string;
    message?: string;
  };
  if (type !== "StripeInvalidRequestError") return error;
  if (!lookup && !param?.startsWith("line_items")) return error;
  return new Error(
    `Stripe refused the price ${price}: ${message} Run pnpm billing:setup to check the prices ` +
      `the environment names (with --write it replaces the ones checkout refuses).`,
    { cause: error },
  );
}

/** Stripe's proration behavior for each way the change policy bills a change. */
const PRORATION: Record<ChangeBilling, Stripe.SubscriptionUpdateParams.ProrationBehavior> = {
  now: "always_invoice",
  nextInvoice: "create_prorations",
  none: "none",
};

/** Whether an invoice line is a proration (Stripe's preview mixes them with the next period). */
function isProration(line: Stripe.InvoiceLineItem) {
  return Boolean(
    line.parent?.subscription_item_details?.proration ||
    line.parent?.invoice_item_details?.proration,
  );
}

/**
 * The confirmation page's figures from Stripe's preview invoice for a change. Billed now
 * (`always_invoice`), the preview is the invoice charged at once: its positive lines are charged
 * and its negative ones credited. On the next invoice, the prorations settled there are the "now"
 * figures (shown as on the next invoice), and that invoice's total the next payment. Billed
 * nothing (a trial), the preview covers only the change itself, so the next payment is `next`:
 * the new plan's price when the trial ends. Exported for the tests.
 */
export function previewFigures(
  invoice: Stripe.Invoice,
  billing: ChangeBilling,
  next: { amount: number; date: Date },
): PlanChangePreview {
  const lines = billing === "now" ? invoice.lines.data : invoice.lines.data.filter(isProration);
  const charged = lines.filter((l) => l.amount > 0).reduce((sum, l) => sum + l.amount, 0);
  const credited = lines.filter((l) => l.amount < 0).reduce((sum, l) => sum - l.amount, 0);
  return {
    currency: invoice.currency.toUpperCase(),
    chargedNow: billing === "none" ? 0 : charged,
    creditedNow: billing === "none" ? 0 : credited,
    next:
      billing === "nextInvoice"
        ? { amount: Math.max(0, invoice.total), date: new Date((invoice.period_end || 0) * 1000) }
        : next,
  };
}

/** Translates a Stripe subscription into the app's provider-neutral shape. */
export function toSnapshot(
  subscription: Stripe.Subscription,
  prices: PriceIds,
  salesPrices: SalesPrices = {},
): SubscriptionSnapshot {
  const organizationId = subscription.metadata.organizationId;
  if (!organizationId) {
    // Checkout sets this metadata; a subscription without it was created outside the app.
    throw new Error(`Stripe subscription ${subscription.id} has no organizationId metadata`);
  }
  const item = subscription.items.data[0];
  if (!item) throw new Error(`Stripe subscription ${subscription.id} has no items`);
  const { product } = item.price;
  const interval = item.price.recurring?.interval === "year" ? "yearly" : "monthly";
  const match =
    planForPrice(prices, item.price.id) ??
    salesPlanForPrice(salesPrices, item.price.id, interval, product && idOf(product)) ??
    // A price since replaced: its product still says the plan.
    (typeof product === "object" && !product.deleted
      ? planForProduct(product.metadata[PRODUCT_PLAN_KEY], interval)
      : null);
  if (!match) {
    // Loud on purpose: it's a configuration error, and the failed webhook makes Stripe retry.
    throw new Error(
      `Stripe subscription ${subscription.id} uses an unknown price, ${item.price.id}: set ` +
        `${PRODUCT_PLAN_KEY} in its product's metadata to the plan's ID (pnpm billing:setup does it for ` +
        "the products it finds), or add it to the STRIPE_PRICE_* variable of its plan (or " +
        "STRIPE_SALES_PRICES for a plan sold by sales) and restart. Stripe sends a webhook that " +
        "failed on it again.",
    );
  }
  const currentPeriodEnd = new Date(item.current_period_end * 1000);

  return {
    organizationId,
    customerId: idOf(subscription.customer),
    subscriptionId: subscription.id,
    createdAt: new Date(subscription.created * 1000),
    plan: match.plan,
    interval: match.interval,
    status: subscription.status,
    currentPeriodEnd,
    // Stripe reports scheduled cancellations either as a date or as "at period end".
    cancelAt: subscription.cancel_at
      ? new Date(subscription.cancel_at * 1000)
      : subscription.cancel_at_period_end
        ? currentPeriodEnd
        : null,
    quantity: item.quantity ?? 1,
    trialEnd: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
  };
}

/** Whether a secret or restricted key belongs to Stripe's test mode or a sandbox. */
export function isStripeTestKey(key: string | undefined): boolean {
  return /^(sk|rk)_test_/.test(key ?? "");
}

export function createStripeProvider({
  stripe,
  webhookSecret,
  prices,
  salesPrices = {},
  tax = false,
  portalConfiguration,
  testMode = false,
}: {
  stripe: Stripe;
  webhookSecret: string;
  prices: PriceIds;
  /** Prices of plans sold by your sales team (STRIPE_SALES_PRICES). */
  salesPrices?: SalesPrices;
  /** Stripe Tax and tax ID collection at checkout (STRIPE_TAX). */
  tax?: boolean;
  /**
   * The customer portal configuration (STRIPE_PORTAL_CONFIGURATION) `pnpm billing:setup` makes,
   * without plan switching, which the app does itself. Unset, the account's default one.
   */
  portalConfiguration?: string;
  /** The secret key is a test one (isStripeTestKey). */
  testMode?: boolean;
}): BillingProvider {
  // With Stripe Tax, checkout needs the customer's billing address to calculate tax, and offers
  // a field for a business tax ID, which then appears on every invoice. An existing customer's
  // address and name are updated from what they enter, so the tax and the invoice match.
  function taxOptions(existingCustomer: boolean): Partial<Stripe.Checkout.SessionCreateParams> {
    if (!tax) return {};
    return {
      automatic_tax: { enabled: true },
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      ...(existingCustomer ? { customer_update: { address: "auto", name: "auto" } } : {}),
    };
  }

  // A plan change made in the app (the confirmation page): the subscription's one item moves to
  // the new price and quantity, billed as the change policy says. A new interval restarts the
  // billing period, which Stripe bills at once ("now" in the policy).
  async function changeItems({ subscriptionId, plan, interval, quantity }: PlanChangeInput) {
    const current = await stripe.subscriptions.retrieve(subscriptionId);
    const item = current.items.data[0];
    if (!item) throw new Error(`Stripe subscription ${current.id} has no items`);
    return { current, items: [{ id: item.id, price: prices[plan][interval], quantity }] };
  }

  /** The customer's subscriptions that give this organization its plan, newest first. */
  async function liveSubscriptions(customer: string, organizationId: string | undefined) {
    // Stripe leaves out the canceled ones unless asked.
    const { data } = await stripe.subscriptions.list({ customer, limit: 100 });
    return data
      .filter((s) => s.metadata.organizationId === organizationId && hasAccess(s.status))
      .sort((a, b) => b.created - a.created || (a.id < b.id ? 1 : -1));
  }

  // Subscription events are not guaranteed to arrive in order, so instead of trusting the
  // event's copy, always read the subscription's CURRENT state. Processing an old event late
  // then still writes the latest state.
  // An organization should have one subscription. If it ever has more (made in the Dashboard, or
  // two checkouts paid at the same moment), an event about any of them stores the newest one that
  // gives access: an older one never replaces it, and takes over again when the newer one ends.
  async function currentSnapshot(subscriptionId: string) {
    const read = (id: string) =>
      stripe.subscriptions.retrieve(id, { expand: ["items.data.price.product"] });
    const asked = await read(subscriptionId);
    const { organizationId } = asked.metadata;
    const live = await liveSubscriptions(idOf(asked.customer), organizationId);
    if (live.length > 1) {
      log.error("an organization is paying for more than one subscription: cancel the extra one", {
        organizationId,
        subscriptions: live.map((s) => s.id).join(", "),
      });
    }
    const current = live[0] && live[0].id !== asked.id ? await read(live[0].id) : asked;
    return toSnapshot(current, prices, salesPrices);
  }

  /**
   * Closes the subscription checkouts this organization left open, so an older tab can't pay for
   * a second subscription.
   */
  async function expireOpenCheckouts(customer: string, organizationId: string) {
    const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 100 });
    for (const session of open.data) {
      if (session.mode !== "subscription" || session.client_reference_id !== organizationId) {
        continue;
      }
      await stripe.checkout.sessions.expire(session.id).catch((error: { type?: string }) => {
        // Paid or expired since the list was read.
        if (error.type !== "StripeInvalidRequestError") throw error;
      });
    }
  }

  // Stripe fills in {CHECKOUT_SESSION_ID} (unencoded, so not through URL): readCheckout.
  const withCheckoutId = (successUrl: string, id = "{CHECKOUT_SESSION_ID}") =>
    `${successUrl}${successUrl.includes("?") ? "&" : "?"}checkout_id=${id}`;

  const paidFor = (session: Stripe.Checkout.Session) =>
    paidAmount(session.amount_total, session.total_details?.amount_tax, session.currency);

  // A one-time purchase counts only once it's paid: some payment methods complete the checkout
  // first and pay later (async_payment_succeeded), so the session's current state is read back.
  async function purchaseEvent(
    eventId: string,
    providerType: string,
    sessionId: string,
  ): Promise<BillingEvent> {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const { organizationId, product, units } = session.metadata ?? {};
    const count = Number(units);
    if (
      // "no_payment_required" is a purchase a promotion code made free, which counts too.
      session.payment_status === "unpaid" ||
      !organizationId ||
      !product ||
      !Number.isInteger(count) ||
      count < 1
    ) {
      return { id: eventId, type: "ignored", providerType };
    }
    const customer = session.customer;
    return {
      id: eventId,
      type: "purchase.completed",
      purchaseId: session.id,
      organizationId,
      customerId: customer ? (typeof customer === "string" ? customer : customer.id) : null,
      product,
      units: count,
      paid: paidFor(session),
    };
  }

  // A refund or lost dispute takes a one-time purchase back. Read back from Stripe: the charge
  // must be refunded in full (partial refunds are goodwill gestures) and the dispute lost (one
  // still open or won changes nothing). The purchase is the checkout session that made the
  // charge; subscription payments have none and are left to their subscription's events.
  async function refundEvent(
    eventId: string,
    providerType: string,
    chargeId: string,
    reason: "refund" | "chargeback",
  ): Promise<BillingEvent> {
    const ignored: BillingEvent = { id: eventId, type: "ignored", providerType };
    const charge = await stripe.charges.retrieve(chargeId);
    if (reason === "refund" && !charge.refunded) return ignored;
    const paymentIntent = charge.payment_intent;
    if (!paymentIntent) return ignored;
    const sessions = await stripe.checkout.sessions.list({
      payment_intent: typeof paymentIntent === "string" ? paymentIntent : paymentIntent.id,
      limit: 1,
    });
    const session = sessions.data[0];
    const { organizationId, product, units } = session?.metadata ?? {};
    const count = Number(units);
    if (
      !session ||
      session.mode !== "payment" ||
      !organizationId ||
      !product ||
      !Number.isInteger(count) ||
      count < 1
    ) {
      return ignored;
    }
    return {
      id: eventId,
      type: "purchase.refunded",
      purchaseId: session.id,
      organizationId,
      product,
      units: count,
      paid: paidFor(session),
      reason,
    };
  }

  return {
    id: "stripe",
    testMode,

    readSubscription: currentSnapshot,

    async readCheckout(checkoutId) {
      const session = await stripe.checkout.sessions.retrieve(checkoutId);
      const subscription = session.subscription;
      if (session.mode !== "subscription" || session.status !== "complete" || !subscription) {
        return null;
      }
      return currentSnapshot(idOf(subscription));
    },

    async createCustomer({ organizationId, name, email }) {
      const customer = await stripe.customers.create({ name, email, metadata: { organizationId } });
      return customer.id;
    },

    async createCheckout(input) {
      if (input.customerId) {
        await expireOpenCheckouts(input.customerId, input.organizationId);
        const [paid] = await liveSubscriptions(input.customerId, input.organizationId);
        if (paid) {
          // Paid a moment ago, in another tab or by someone else, and the webhook isn't here yet:
          // Billing reads that checkout back instead of selling a second subscription.
          const { data } = await stripe.checkout.sessions.list({ subscription: paid.id, limit: 1 });
          return { url: data[0] ? withCheckoutId(input.successUrl, data[0].id) : input.successUrl };
        }
      }
      const price = prices[input.plan][input.interval];
      const session = await stripe.checkout.sessions
        .create({
          mode: "subscription",
          line_items: [{ price, quantity: input.quantity }],
          ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
          client_reference_id: input.organizationId,
          metadata: { organizationId: input.organizationId },
          subscription_data: {
            metadata: { organizationId: input.organizationId },
            // Checkout still collects a card, so the subscription converts when the trial ends
            // unless it's canceled. docs/billing.md shows how to start trials without one.
            ...(input.trialDays > 0 ? { trial_period_days: input.trialDays } : {}),
          },
          allow_promotion_codes: true,
          ...taxOptions(Boolean(input.customerId)),
          // Stripe Checkout speaks every language the app ships with (en, zh); check its list of
          // locales when adding one.
          locale: input.locale as Stripe.Checkout.SessionCreateParams.Locale,
          success_url: withCheckoutId(input.successUrl),
          cancel_url: input.cancelUrl,
        })
        .catch((error: unknown) => {
          throw explainPriceRefusal(error, price);
        });
      if (!session.url) throw new Error("Stripe returned a checkout session without a URL");
      return { url: session.url };
    },

    async createPurchaseCheckout(input) {
      const price = input.product.priceIds?.stripe;
      if (!price) {
        throw new Error(
          `No Stripe price is configured for the product ${input.product.id}: set priceIds.stripe ` +
            "where the product is defined (docs/billing.md, One-time purchases)",
        );
      }
      // Read before the session exists, so a price that isn't the one shown can't be paid.
      const catalog = await stripe.prices.retrieve(price).catch((error: unknown) => {
        throw explainPriceRefusal(error, price, true);
      });
      checkPurchasePrice(input.product, {
        id: price,
        cents: catalog.unit_amount,
        currency: catalog.currency,
        recurring: catalog.type === "recurring",
      });
      const session = await stripe.checkout.sessions
        .create({
          mode: "payment",
          line_items: [{ price, quantity: 1 }],
          allow_promotion_codes: true,
          ...(input.customerId
            ? { customer: input.customerId }
            : { customer_email: input.email, customer_creation: "always" }),
          client_reference_id: input.organizationId,
          // Read back when the payment completes; set here, server-side, never by the browser.
          metadata: {
            organizationId: input.organizationId,
            product: input.product.id,
            units: String(input.product.units),
          },
          ...taxOptions(Boolean(input.customerId)),
          locale: input.locale as Stripe.Checkout.SessionCreateParams.Locale,
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
        })
        .catch((error: unknown) => {
          throw explainPriceRefusal(error, price);
        });
      if (!session.url) throw new Error("Stripe returned a checkout session without a URL");
      return { url: session.url };
    },

    // An invoice item on the subscription is billed with its next invoice. Stripe's idempotency
    // key makes a repeated call (a retried job) add it once.
    idempotentCharges: true,
    async chargeOnNextInvoice(charge) {
      await stripe.invoiceItems.create(
        {
          customer: charge.customerId,
          subscription: charge.subscriptionId,
          currency: CURRENCY.toLowerCase(),
          amount: charge.quantity * charge.unitAmountCents,
          description: charge.description,
        },
        { idempotencyKey: charge.idempotencyKey },
      );
    },

    // Plans change in the app, after the confirmation page, rather than in Stripe's portal: the
    // portal decides upgrade or downgrade by price at the current quantity, so a per-member plan
    // for a few members looks cheaper than a flat one and is put off to the period end, priced
    // for one member. The app knows the plans' order and the member count.
    planChange: {
      async preview(input) {
        const { current, items } = await changeItems(input);
        const currentInterval = current.items.data[0]!.price.recurring?.interval;
        const newPeriod =
          input.billing !== "none" &&
          currentInterval !== (input.interval === "yearly" ? "year" : "month");
        const invoice = await stripe.invoices.createPreview({
          subscription: current.id,
          subscription_details: { items, proration_behavior: PRORATION[input.billing] },
          ...(tax ? { automatic_tax: { enabled: true } } : {}),
        });
        // The next payment after a change billed now, or after a trial: the plan's price when the
        // period (or the trial) ends, a new period's end when the interval changes.
        const end = new Date(current.items.data[0]!.current_period_end * 1000);
        if (newPeriod) {
          end.setTime(Date.now());
          if (input.interval === "yearly") end.setFullYear(end.getFullYear() + 1);
          else end.setMonth(end.getMonth() + 1);
        }
        const unit = await stripe.prices.retrieve(items[0]!.price);
        return previewFigures(invoice, input.billing, {
          amount: (unit.unit_amount ?? 0) * input.quantity,
          date: end,
        });
      },
      async apply(input) {
        const { current, items } = await changeItems(input);
        // A change scheduled earlier (in the Dashboard, or by the portal before plans changed
        // here) owns the subscription until released; the person's choice now replaces it.
        if (current.schedule) {
          await stripe.subscriptionSchedules.release(
            typeof current.schedule === "string" ? current.schedule : current.schedule.id,
          );
        }
        if (input.billing !== "now") {
          await stripe.subscriptions.update(current.id, {
            items,
            proration_behavior: PRORATION[input.billing],
          });
          return;
        }
        // Charged now: Stripe holds the change until its invoice is paid. When the bank asks for a
        // confirmation (3-D Secure) or declines the card, the person finishes on the invoice's
        // page; left unpaid, Stripe drops the change within a day and the plan stays as it was.
        const updated = await stripe.subscriptions.update(current.id, {
          items,
          proration_behavior: PRORATION[input.billing],
          payment_behavior: "pending_if_incomplete",
          expand: ["latest_invoice"],
        });
        if (!updated.pending_update) return;
        const invoice = updated.latest_invoice;
        const paymentUrl =
          invoice && typeof invoice !== "string" ? invoice.hosted_invoice_url : null;
        if (!paymentUrl) {
          throw new Error(`Stripe gave no payment page for the change to ${current.id}`);
        }
        return { paymentUrl };
      },
    },

    async updateQuantity({ subscription, quantity }) {
      const current = await stripe.subscriptions.retrieve(subscription.subscriptionId);
      const item = current.items.data[0];
      if (!item) throw new Error(`Stripe subscription ${current.id} has no items`);
      await stripe.subscriptions.update(current.id, {
        items: [{ id: item.id, quantity }],
        proration_behavior: "create_prorations",
      });
    },

    async createPortal({ customerId, returnUrl }) {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
        ...(portalConfiguration ? { configuration: portalConfiguration } : {}),
      });
      return { url: session.url };
    },

    async parseWebhook(rawBody, headers): Promise<BillingEvent> {
      const signature = headers.get("stripe-signature");
      if (!signature) {
        throw new WebhookSignatureError("no stripe-signature header, so it isn't from Stripe");
      }
      let event: Stripe.Event;
      try {
        event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
      } catch (error) {
        // Signed by Stripe but unreadable isn't a wrong secret: it surfaces as its own error.
        if ((error as Stripe.errors.StripeError).type !== "StripeSignatureVerificationError") {
          throw error;
        }
        throw new WebhookSignatureError(
          "the signature doesn't match STRIPE_WEBHOOK_SECRET, or is over 5 minutes old. Use this " +
            "endpoint's own signing secret: test mode, live mode and `stripe listen` each have one",
        );
      }

      switch (event.type) {
        case "customer.subscription.created":
        case "customer.subscription.updated":
        case "customer.subscription.deleted":
          return {
            id: event.id,
            type: "subscription.changed",
            subscription: await currentSnapshot(event.data.object.id),
          };

        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          if (event.data.object.mode === "payment") {
            return purchaseEvent(event.id, event.type, event.data.object.id);
          }
          if (event.type === "checkout.session.async_payment_succeeded") {
            return { id: event.id, type: "ignored", providerType: event.type };
          }
          const session = event.data.object;
          const customer = session.customer;
          if (session.mode !== "subscription" || !session.client_reference_id || !customer) {
            return { id: event.id, type: "ignored", providerType: event.type };
          }
          return {
            id: event.id,
            type: "checkout.completed",
            organizationId: session.client_reference_id,
            customerId: typeof customer === "string" ? customer : customer.id,
          };
        }

        case "invoice.payment_failed": {
          const invoice = event.data.object;
          const subscription = invoice.parent?.subscription_details?.subscription;
          if (!subscription) return { id: event.id, type: "ignored", providerType: event.type };
          const snapshot = await currentSnapshot(
            typeof subscription === "string" ? subscription : subscription.id,
          );
          // A plan change waiting for its payment (planChange.apply): the plan they have is still
          // paid for, so "your payment failed" would be wrong.
          if (invoice.billing_reason === "subscription_update" && snapshot.status === "active") {
            return { id: event.id, type: "ignored", providerType: event.type };
          }
          return { id: event.id, type: "payment.failed", organizationId: snapshot.organizationId };
        }

        case "charge.refunded":
          return refundEvent(event.id, event.type, event.data.object.id, "refund");

        case "charge.dispute.closed": {
          const dispute = await stripe.disputes.retrieve(event.data.object.id);
          if (dispute.status !== "lost") {
            return { id: event.id, type: "ignored", providerType: event.type };
          }
          const charge = typeof dispute.charge === "string" ? dispute.charge : dispute.charge.id;
          return refundEvent(event.id, event.type, charge, "chargeback");
        }

        default:
          return { id: event.id, type: "ignored", providerType: event.type };
      }
    },
  };
}
