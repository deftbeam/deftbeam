import { after } from "next/server";

import { notifyPaymentFailed } from "@/features/billing/notifications";
import { billingExtensions } from "@/lib/billing/extensions";
import { processBillingEvent } from "@/lib/billing/process-event";
import { billingProvider } from "@/lib/billing/server";
import { billingStore } from "@/lib/billing/store";
import { WebhookSignatureError } from "@/lib/billing/types";

// The ONLY place subscription state changes. Register this URL with the payment provider
// (Stripe: Developers -> Webhooks, or `stripe listen --forward-to localhost:3000/api/billing/webhook`).
export async function POST(request: Request) {
  const provider = billingProvider();
  // The signature covers the exact bytes sent, so read the raw body, not parsed JSON.
  const rawBody = await request.text();

  let event;
  try {
    event = await provider.parseWebhook(rawBody, request.headers);
  } catch (error) {
    if (error instanceof WebhookSignatureError) {
      return Response.json({ error: "invalid signature" }, { status: 400 });
    }
    throw error;
  }

  // Throwing here returns a 500, which makes the provider retry the event later.
  const result = await processBillingEvent(event, provider.id, billingStore);
  if (result.status === "processed" && result.notify) {
    const { organizationId } = result.notify;
    after(() => notifyPaymentFailed(organizationId));
  }
  if (result.status === "processed" && event.type === "subscription.changed") {
    for (const extension of billingExtensions) {
      extension.subscriptionChanged?.(event.subscription.organizationId);
    }
  }
  return Response.json({ received: true, result: result.status });
}
