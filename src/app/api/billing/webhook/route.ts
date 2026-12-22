import { applyBillingEvent } from "@/features/billing/apply-event";
import { billingProvider } from "@/lib/billing/server";
import { WebhookSignatureError } from "@/lib/billing/types";
import { createLogger } from "@/lib/logger";

const log = createLogger("billing");

// Where the payment provider reports changes. Register this URL with it (Stripe: Developers ->
// Webhooks, or `stripe listen --forward-to localhost:3000/api/billing/webhook`). Subscription
// state changes only through applyBillingEvent(), from what the provider reports.
export async function POST(request: Request) {
  const provider = billingProvider();
  // The signature covers the exact bytes sent, so read the raw body, not parsed JSON.
  const rawBody = await request.text();

  let event;
  try {
    event = await provider.parseWebhook(rawBody, request.headers);
  } catch (error) {
    if (error instanceof WebhookSignatureError) {
      // Without this line a wrong webhook secret goes unnoticed: checkout still works, because the
      // billing page reads it back itself, while renewals and cancellations never arrive.
      log.warn("webhook refused", { provider: provider.id, reason: error.message });
      return Response.json({ error: "invalid signature" }, { status: 400 });
    }
    throw error;
  }

  const result = await applyBillingEvent(event, provider.id);
  return Response.json({ received: true, result: result.status });
}
