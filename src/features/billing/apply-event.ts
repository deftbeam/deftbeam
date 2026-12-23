import "server-only";

import { after } from "next/server";

import { notifyPaymentFailed } from "@/features/billing/notifications";
import { billingExtensions } from "@/lib/billing/extensions";
import { accountAtProvider, hasAccess } from "@/lib/billing/entitlements";
import { processBillingEvent } from "@/lib/billing/internal/process-event";
import { billingStore } from "@/lib/billing/internal/store";
import { billingProvider, readBillingAccount } from "@/lib/billing/server";
import type { BillingEvent } from "@/lib/billing/types";
import { recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";

const log = createLogger("billing");

/**
 * An older subscription doesn't replace a newer one while both give access. The provider picks
 * the newest among one customer's; this covers two customers (each first checkout used to make
 * its own, and one can be made by hand), by reading the stored one's current state too.
 */
async function newestSubscription(event: BillingEvent, providerId: string): Promise<BillingEvent> {
  if (event.type !== "subscription.changed" || !hasAccess(event.subscription.status)) return event;
  const { subscription } = event;
  const own = accountAtProvider(await readBillingAccount(subscription.organizationId), providerId);
  if (
    !own?.subscriptionId ||
    own.subscriptionId === subscription.subscriptionId ||
    own.customerId === subscription.customerId ||
    !hasAccess(own.status)
  ) {
    return event;
  }
  try {
    const stored = await billingProvider().readSubscription?.(own.subscriptionId);
    if (!stored?.createdAt || !subscription.createdAt || !hasAccess(stored.status)) return event;
    log.error("an organization is paying for more than one subscription: cancel the extra one", {
      organizationId: subscription.organizationId,
      subscriptions: `${stored.subscriptionId}, ${subscription.subscriptionId}`,
    });
    return stored.createdAt > subscription.createdAt ? { ...event, subscription: stored } : event;
  } catch (error) {
    // Not in this provider account (test keys replaced by live ones): the event's one counts.
    log.warn("reading the stored subscription failed, storing the event's", {
      organizationId: subscription.organizationId,
      error,
    });
    return event;
  }
}

/**
 * Processes a billing event and everything that follows it: the one path that changes
 * subscription state. The webhook calls it with what the provider sent; a repair calls it with a
 * subscription re-read from the provider (`readSubscription`, ./types.ts in lib/billing). Either
 * way it's stored once per event ID, in the same transaction as its effect.
 */
export async function applyBillingEvent(received: BillingEvent, provider: string) {
  const event = await newestSubscription(received, provider);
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
