import { PLANS, SUBSCRIPTION_PLAN_IDS, type Limits, type Plan, type PlanId } from "./plans";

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

/** A plan given to an organization outside its subscription, until a moment. */
export type PlanGrant = { plan: PlanId; endsAt: Date };

// Plans from lowest to highest, for choosing between a subscription and a grant.
const PLAN_ORDER: readonly PlanId[] = ["free", ...SUBSCRIPTION_PLAN_IDS];

/**
 * The plan an organization can use right now: its subscription's, or a grant's while the grant
 * lasts and is higher, so a grant never takes away what the organization pays for. `grant` is the
 * grant in effect, null when the subscription's plan applies.
 */
export function planInEffect(
  account: { plan: string; status: string | null } | null | undefined,
  grants: readonly (PlanGrant | null)[],
  now = new Date(),
): { plan: Plan; grant: PlanGrant | null } {
  let plan = effectivePlan(account);
  let grant: PlanGrant | null = null;
  for (const candidate of grants) {
    if (!candidate || candidate.endsAt <= now || !(candidate.plan in PLANS)) continue;
    if (PLAN_ORDER.indexOf(candidate.plan) > PLAN_ORDER.indexOf(plan.id)) {
      plan = PLANS[candidate.plan];
      grant = candidate;
    }
  }
  return { plan, grant };
}

/**
 * Whether the organization can still start a free trial: only one that has never had a
 * subscription. One trial per organization, so canceling and subscribing again doesn't start
 * another.
 */
export function canStartTrial(
  account: { subscriptionId: string | null } | null | undefined,
): boolean {
  return !account?.subscriptionId;
}

// The longest free period a checkout is asked for: Stripe refuses a longer one.
const MAX_FREE_DAYS = 730;

/**
 * The free days a checkout for `plan` starts with: the plan's trial, unless it was used. While a
 * plan given by hand (`grant`, the one in effect) already includes `plan`, at least the days left of
 * it, so whoever subscribes before it ends loses none of them: they overlap the trial, and aren't
 * added to it. A plan above the one given isn't free yet, so it's charged from the start.
 */
export function trialDaysFor(
  plan: Plan,
  account: { subscriptionId: string | null } | null | undefined,
  grant: PlanGrant | null = null,
  now = new Date(),
): number {
  const trial = canStartTrial(account) ? plan.trialDays : 0;
  if (!grant || PLAN_ORDER.indexOf(plan.id) > PLAN_ORDER.indexOf(grant.plan)) return trial;
  return Math.max(trial, Math.min(MAX_FREE_DAYS, trialDaysLeft(grant.endsAt, now)));
}

/**
 * The billing account if `providerId` (the configured provider) stored it, null otherwise. After
 * BILLING_PROVIDER changes (the local provider in development, then Stripe on the same
 * database), an account the previous provider stored still counts for the plan and for the
 * trial already used, but its customer and subscription IDs mean nothing to the new provider:
 * code that sends them to it (checkout, the portal, plan changes) reads them through this.
 */
export function accountAtProvider<Account extends { provider: string }>(
  account: Account | null | undefined,
  providerId: string,
): Account | null {
  return account?.provider === providerId ? account : null;
}

/**
 * Whether the organization still pays through the provider used before BILLING_PROVIDER changed:
 * a checkout at the new one would be a second subscription. That provider's webhooks no longer
 * reach the app, so this stays true until you mark the subscription canceled (docs/billing.md,
 * "Switching providers"). The local provider never charges anyone, so it holds nothing back.
 */
export function paysPreviousProvider(
  account: { provider: string; status: string | null } | null | undefined,
  providerId: string,
): boolean {
  return Boolean(
    account &&
    account.provider !== providerId &&
    ![account.provider, providerId].includes("local") &&
    hasAccess(account.status),
  );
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

/**
 * Whether an organization's subscription keeps it from being deleted: one still paid for and not
 * set to end would keep charging with no organization left to use it.
 */
export function blocksDeletion(
  account: { plan: string | null; status: string | null; cancelAt: Date | null } | null,
): boolean {
  return Boolean(
    account &&
    hasAccess(account.status) &&
    account.plan &&
    account.plan !== "free" &&
    !account.cancelAt,
  );
}
