import { after } from "next/server";

import { notifyPaymentFailed } from "@/features/billing/notifications";
import { billingExtensions } from "@/lib/billing/extensions";
import { processBillingEvent } from "@/lib/billing/process-event";
import { billingProvider } from "@/lib/billing/server";
import { billingStore } from "@/lib/billing/store";
import { WebhookSignatureError } from "@/lib/billing/types";
import { recordEvent } from "@/lib/events/server";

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
    const { subscription } = event;
    for (const extension of billingExtensions) {
      extension.subscriptionChanged?.(subscription.organizationId);
    }
    await recordEvent({
      type: "billing.subscriptionChanged",
      organizationId: subscription.organizationId,
      actorId: null,
      target: { type: "subscription", id: subscription.subscriptionId },
      data: {
        plan: subscription.plan,
        interval: subscription.interval,
        status: subscription.status,
        cancelAt: subscription.cancelAt?.toISOString() ?? "",
      },
      ip: null,
    });
  }
  return Response.json({ received: true, result: result.status });
}
