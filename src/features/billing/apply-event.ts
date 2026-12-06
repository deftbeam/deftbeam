import "server-only";

import { after } from "next/server";

import { notifyPaymentFailed } from "@/features/billing/notifications";
import { billingExtensions } from "@/lib/billing/extensions";
import { processBillingEvent } from "@/lib/billing/internal/process-event";
import { billingStore } from "@/lib/billing/internal/store";
import type { BillingEvent } from "@/lib/billing/types";
import { recordEvent } from "@/lib/events/server";

/**
 * Processes a billing event and everything that follows it: the one path that changes
 * subscription state. The webhook calls it with what the provider sent; a repair calls it with a
 * subscription re-read from the provider (`readSubscription`, ./types.ts in lib/billing). Either
 * way it's stored once per event ID, in the same transaction as its effect.
 */
export async function applyBillingEvent(event: BillingEvent, provider: string) {
  // Throwing here returns a 500 from the webhook, which makes the provider retry the event later.
  const result = await processBillingEvent(event, provider, billingStore);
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
  return result;
}
