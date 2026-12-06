import type { billingAccount } from "@/lib/db/schema";

import type { Interval, SubscriptionPlanId } from "../plans";
import type { SubscriptionSnapshot } from "../types";

type Account = typeof billingAccount.$inferSelect;

/** The stored copy of a subscription, as a snapshot a provider can update from. */
export function snapshotFromAccount(account: Account): SubscriptionSnapshot | null {
  if (!account.subscriptionId || !account.customerId || !account.interval) return null;
  return {
    organizationId: account.organizationId,
    customerId: account.customerId,
    subscriptionId: account.subscriptionId,
    plan: account.plan as SubscriptionPlanId,
    interval: account.interval as Interval,
    status: account.status ?? "active",
    currentPeriodEnd: account.currentPeriodEnd,
    cancelAt: account.cancelAt,
    quantity: account.quantity,
    trialEnd: account.trialEnd,
  };
}
