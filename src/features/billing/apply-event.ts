import "server-only";

import { after } from "next/server";

import { notifyPaymentFailed } from "@/features/billing/notifications";
import { billingExtensions } from "@/lib/billing/extensions";
import { accountAtProvider, hasAccess } from "@/lib/billing/entitlements";
import { AccountChangedError, processBillingEvent } from "@/lib/billing/internal/process-event";
import { billingStore } from "@/lib/billing/internal/store";
import { billingProvider, readBillingAccount } from "@/lib/billing/server";
import type { BillingEvent, SubscriptionSnapshot } from "@/lib/billing/types";
import { recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";

const log = createLogger("billing");

/** Times a subscription is read when others keep changing the account meanwhile. */
const MAX_READS = 3;

type SubscriptionEvent = Extract<BillingEvent, { type: "subscription.changed" }>;
type Account = Awaited<ReturnType<typeof readBillingAccount>>;

/**
 * An older subscription doesn't replace a newer one while both give access. The provider picks
 * the newest among one customer's; this covers two customers (each first checkout used to make
 * its own, and one can be made by hand), by reading the stored one's current state too.
 */
async function newestSubscription(
  event: SubscriptionEvent,
  account: Account,
  providerId: string,
): Promise<SubscriptionEvent> {
  const { subscription } = event;
  if (!hasAccess(subscription.status)) return event;
  const own = accountAtProvider(account, providerId);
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
 * Stores the subscription as the provider has it now. Two events handled at once each read it
 * before they store it, and the one that read first can store last: an active copy over the
 * cancellation that followed. So it's read after noting when the account was last written, and
 * read again if the account was written in between. The database isn't held while the provider
 * answers.
 */
async function storeCurrent(
  received: SubscriptionEvent,
  read: (subscriptionId: string) => Promise<SubscriptionSnapshot>,
  providerId: string,
) {
  for (let reads = 1; ; reads++) {
    const account = await readBillingAccount(received.subscription.organizationId);
    const subscription = await read(received.subscription.subscriptionId);
    const event = await newestSubscription({ ...received, subscription }, account, providerId);
    try {
      const readAgainst = account?.updatedAt ?? null;
      return {
        event,
        result: await processBillingEvent(event, providerId, billingStore, readAgainst),
      };
    } catch (error) {
      if (!(error instanceof AccountChangedError) || reads === MAX_READS) throw error;
    }
  }
}

/**
 * Processes a billing event and everything that follows it: the one path that changes
 * subscription state. The webhook calls it with what the provider sent; a repair calls it with a
 * subscription re-read from the provider (`readSubscription`, ./types.ts in lib/billing). Either
 * way it's stored once per event ID, in the same transaction as its effect.
 */
export async function applyBillingEvent(received: BillingEvent, provider: string) {
  const billing = billingProvider();
  const readSubscription = billing.readSubscription?.bind(billing);
  // Throwing here returns a 500 from the webhook, which makes the provider retry the event later.
  const { event, result } =
    received.type === "subscription.changed" && readSubscription
      ? await storeCurrent(received, readSubscription, provider)
      : { event: received, result: await processBillingEvent(received, provider, billingStore) };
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
