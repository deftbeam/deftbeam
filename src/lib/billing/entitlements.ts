import { PLANS, type Limits, type Plan, type PlanId } from "./plans";

// Statuses that keep paid features on. past_due is included on purpose: the provider retries a
// failed payment for days before canceling, and customers shouldn't lose access mid-retry.
// If the retries fail, the provider cancels the subscription and access falls back to Free.
export const ACCESS_STATUSES = ["active", "trialing", "past_due"] as const;

export function hasAccess(status: string | null | undefined): boolean {
  return (ACCESS_STATUSES as readonly string[]).includes(status ?? "");
}

/** The plan an organization can use right now, given its stored subscription (if any). */
export function effectivePlan(
  account: { plan: string; status: string | null } | null | undefined,
): Plan {
  if (!account || !hasAccess(account.status)) return PLANS.free;
  return PLANS[account.plan as PlanId] ?? PLANS.free;
}

/**
 * The free trial a checkout for `plan` starts: the plan's trial for an organization that has
 * never had a subscription, nothing otherwise. One trial per organization, so canceling and
 * subscribing again doesn't start another.
 */
export function trialDaysFor(
  plan: Plan,
  account: { subscriptionId: string | null } | null | undefined,
): number {
  return account?.subscriptionId ? 0 : plan.trialDays;
}

/** Whole days left until `trialEnd`, rounded up; 0 once it has passed. */
export function trialDaysLeft(trialEnd: Date, now = new Date()): number {
  return Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / 86_400_000));
}

/** Whether the plan allows one more of `limit`, given how many are already used. */
export function can(plan: Plan, limit: keyof Limits, used: number): boolean {
  return used < plan.limits[limit];
}

/** Whether a file of `bytes` still fits in the plan's storage, given what's stored already. */
export function canStore(plan: Plan, usedBytes: number, bytes: number): boolean {
  return usedBytes + bytes <= plan.limits.storageMb * 1024 * 1024;
}

/** A limit for display: the number, or `unlimited` (the translated word) for no limit. */
export function formatLimit(value: number, unlimited: string): string {
  return Number.isFinite(value) ? String(value) : unlimited;
}
