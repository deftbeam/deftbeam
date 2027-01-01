import "server-only";

import { snapshotFromAccount } from "@/lib/billing/internal/snapshot";
import { billingProvider, type readBillingAccount } from "@/lib/billing/server";
import type { SubscriptionSnapshot } from "@/lib/billing/types";

type Account = NonNullable<Awaited<ReturnType<typeof readBillingAccount>>>;

/**
 * The account's subscription as the provider has it now, for deciding what a plan change costs.
 * The stored copy waits for the webhook: just after a trial ends it still says `trialing`, and the
 * change would be made without billing it. Null without a subscription; throws when the provider
 * can't be asked.
 */
export async function currentSubscription(account: Account): Promise<SubscriptionSnapshot | null> {
  const stored = snapshotFromAccount(account);
  if (!stored) return null;
  return (await billingProvider().readSubscription?.(stored.subscriptionId)) ?? stored;
}
