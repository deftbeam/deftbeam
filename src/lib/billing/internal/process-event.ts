import { hasAccess } from "../entitlements";
import type { BillingEvent, PaidAmount, SubscriptionSnapshot } from "../types";

/**
 * Prevents a delayed or replayed webhook/checkout for an older canceled subscription from
 * overwriting a different, currently active subscription for the same organization.
 */
export function shouldOverwriteSubscription(
  existing: { subscriptionId: string | null; status: string | null } | null | undefined,
  incoming: { subscriptionId: string; status: string },
): boolean {
  if (!existing?.subscriptionId || existing.subscriptionId === incoming.subscriptionId) return true;
  return !(hasAccess(existing.status) && !hasAccess(incoming.status));
}

/**
 * The organization's account was written after the provider was asked for the subscription, so what
 * it answered may be older than what's stored. Nothing was written: ask again and retry.
 */
export class AccountChangedError extends Error {
  constructor(organizationId: string) {
    super(
      `billing of organization ${organizationId} changed while its subscription was being read`,
    );
    this.name = "AccountChangedError";
  }
}

/** The writes event processing needs, run inside one database transaction. */
export interface BillingStoreTx {
  /** Records the event; returns false if it was already recorded (a duplicate delivery). */
  recordEvent(event: { id: string; type: string; provider: string }): Promise<boolean>;
  /** Also locks the organization until the end, so its events are applied one at a time. */
  organizationExists(organizationId: string): Promise<boolean>;
  /** When the organization's account was last written (`updatedAt`); null without one. */
  accountVersion(organizationId: string): Promise<Date | null>;
  /** Returns false when it kept the stored subscription (`shouldOverwriteSubscription`). */
  saveSubscription(provider: string, subscription: SubscriptionSnapshot): Promise<boolean>;
  /**
   * Links the customer to an account that has none from this provider, creating the account if
   * needed: the first one stays, so two checkouts started at once end up with the same customer.
   * An account holding a subscription (from any provider) is left as it is: its customer was
   * saved with the subscription, and only `saveSubscription` replaces it.
   */
  saveCustomer(provider: string, organizationId: string, customerId: string): Promise<void>;
  /** Records a completed one-time purchase once per purchase ID; a repeat does nothing. */
  recordPurchase(purchase: {
    purchaseId: string;
    provider: string;
    organizationId: string;
    product: string;
    units: number;
    paid: PaidAmount | null;
  }): Promise<void>;
  /**
   * Marks a purchase refunded or charged back, recording it first if its completion hasn't
   * arrived yet, so a late `purchase.completed` can't give it back. A repeat does nothing new.
   */
  refundPurchase(refund: {
    purchaseId: string;
    provider: string;
    organizationId: string;
    product: string;
    units: number;
    paid: PaidAmount | null;
    reason: "refund" | "chargeback";
  }): Promise<void>;
}

export interface BillingStore {
  transaction<T>(work: (tx: BillingStoreTx) => Promise<T>): Promise<T>;
}

export type ProcessResult =
  | { status: "processed"; notify?: { type: "payment.failed"; organizationId: string } }
  | { status: "duplicate" }
  | { status: "ignored"; reason: string };

/**
 * Applies one webhook event. Safe to call any number of times with the same event: the event
 * ID is recorded in the same transaction as its effects, so a duplicate delivery is skipped,
 * and a failure rolls back both, letting the provider's retry try again.
 *
 * `readAgainst` is the account's `updatedAt` (null without an account) from before the event's
 * subscription was read. If the account was written since, it throws `AccountChangedError`.
 *
 * Notifications (emails) are returned instead of sent, so the caller sends them only after
 * the transaction has committed.
 */
export async function processBillingEvent(
  event: BillingEvent,
  provider: string,
  store: BillingStore,
  readAgainst?: Date | null,
): Promise<ProcessResult> {
  if (event.type === "ignored")
    return { status: "ignored", reason: `unhandled ${event.providerType}` };

  return store.transaction(async (tx): Promise<ProcessResult> => {
    const isNew = await tx.recordEvent({ id: event.id, type: event.type, provider });
    if (!isNew) return { status: "duplicate" };

    const organizationId =
      event.type === "subscription.changed"
        ? event.subscription.organizationId
        : event.organizationId;
    // Events can outlive their organization (deleted after canceling). Nothing to update then;
    // the event stays recorded so retries don't loop.
    if (!(await tx.organizationExists(organizationId))) {
      return { status: "ignored", reason: `organization ${organizationId} no longer exists` };
    }

    switch (event.type) {
      case "subscription.changed":
        // Compared under the organization's lock, so nothing is written in between.
        if (
          readAgainst !== undefined &&
          (await tx.accountVersion(organizationId))?.getTime() !== readAgainst?.getTime()
        ) {
          throw new AccountChangedError(organizationId);
        }
        return (await tx.saveSubscription(provider, event.subscription))
          ? { status: "processed" }
          : { status: "ignored", reason: "another subscription gives access" };
      case "checkout.completed":
        await tx.saveCustomer(provider, event.organizationId, event.customerId);
        return { status: "processed" };
      case "payment.failed":
        return { status: "processed", notify: { type: "payment.failed", organizationId } };
      case "purchase.completed":
        if (event.customerId) await tx.saveCustomer(provider, organizationId, event.customerId);
        await tx.recordPurchase({
          purchaseId: event.purchaseId,
          provider,
          organizationId,
          product: event.product,
          units: event.units,
          paid: event.paid,
        });
        return { status: "processed" };
      case "purchase.refunded":
        await tx.refundPurchase({
          purchaseId: event.purchaseId,
          provider,
          organizationId,
          product: event.product,
          units: event.units,
          paid: event.paid,
          reason: event.reason,
        });
        return { status: "processed" };
    }
  });
}
