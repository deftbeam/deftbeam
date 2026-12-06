import type Stripe from "stripe";

/**
 * The events the webhook handles (parseWebhook in ./stripe.ts): what the endpoint must be
 * subscribed to. `pnpm billing:setup --webhook <url>` creates the endpoint with these.
 */
export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
  "charge.refunded",
  "charge.dispute.closed",
] as const satisfies readonly Stripe.WebhookEndpointCreateParams.EnabledEvent[];
