import type Stripe from "stripe";

import { planForPrice, type PriceIds } from "./price-ids";
import {
  WebhookSignatureError,
  type BillingEvent,
  type BillingProvider,
  type SubscriptionSnapshot,
} from "./types";

/** Translates a Stripe subscription into the app's provider-neutral shape. */
export function toSnapshot(
  subscription: Stripe.Subscription,
  prices: PriceIds,
): SubscriptionSnapshot {
  const organizationId = subscription.metadata.organizationId;
  if (!organizationId) {
    // Checkout sets this metadata; a subscription without it was created outside the app.
    throw new Error(`Stripe subscription ${subscription.id} has no organizationId metadata`);
  }
  const item = subscription.items.data[0];
  const match = item ? planForPrice(prices, item.price.id) : null;
  if (!item || !match) {
    // Loud on purpose: a price missing from STRIPE_PRICE_* is a configuration error, and the
    // failed webhook makes Stripe retry once it's fixed.
    throw new Error(`Stripe subscription ${subscription.id} uses an unknown price`);
  }
  const currentPeriodEnd = new Date(item.current_period_end * 1000);
  const customer = subscription.customer;

  return {
    organizationId,
    customerId: typeof customer === "string" ? customer : customer.id,
    subscriptionId: subscription.id,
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

export function createStripeProvider({
  stripe,
  webhookSecret,
  prices,
}: {
  stripe: Stripe;
  webhookSecret: string;
  prices: PriceIds;
}): BillingProvider {
  // Subscription events are not guaranteed to arrive in order, so instead of trusting the
  // event's copy, always read the subscription's CURRENT state. Processing an old event late
  // then still writes the latest state.
  async function currentSnapshot(subscriptionId: string) {
    return toSnapshot(await stripe.subscriptions.retrieve(subscriptionId), prices);
  }

  return {
    id: "stripe",

    async createCheckout(input) {
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: prices[input.plan][input.interval], quantity: input.quantity }],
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
        // Stripe Checkout speaks every language the app ships with (en, zh); check its list of
        // locales when adding one.
        locale: input.locale as Stripe.Checkout.SessionCreateParams.Locale,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
      });
      if (!session.url) throw new Error("Stripe returned a checkout session without a URL");
      return { url: session.url };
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
      });
      return { url: session.url };
    },

    async parseWebhook(rawBody, headers): Promise<BillingEvent> {
      let event: Stripe.Event;
      try {
        event = await stripe.webhooks.constructEventAsync(
          rawBody,
          headers.get("stripe-signature") ?? "",
          webhookSecret,
        );
      } catch {
        throw new WebhookSignatureError();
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

        case "checkout.session.completed": {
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
          const subscription = event.data.object.parent?.subscription_details?.subscription;
          if (!subscription) return { id: event.id, type: "ignored", providerType: event.type };
          const snapshot = await currentSnapshot(
            typeof subscription === "string" ? subscription : subscription.id,
          );
          return { id: event.id, type: "payment.failed", organizationId: snapshot.organizationId };
        }

        default:
          return { id: event.id, type: "ignored", providerType: event.type };
      }
    },
  };
}
