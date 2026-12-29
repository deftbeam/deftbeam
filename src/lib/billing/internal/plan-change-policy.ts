import { type PlanGrant, trialDaysLeft } from "../entitlements";
import { PLANS, type Interval, type PaidPlanId, type SubscriptionPlanId } from "../plans";

// When a plan change takes effect and how it's billed (docs/billing.md, "Changing plans"). Plan
// changes made in the app (providers with `planChange`) follow it; Stripe's customer portal is set
// up to match by `pnpm billing:setup`. The provider works out the money; this decides only the
// timing. Pure, so every case is tested without a provider.

/**
 * How the provider bills a change made now: the prorated difference charged now, the difference
 * settled on the next invoice (a downgrade's credit), or nothing (a free trial).
 */
export type ChangeBilling = "now" | "nextInvoice" | "none";

export type ChangeDirection = "upgrade" | "downgrade";

export type ChangeDecision =
  | { when: "now"; billing: ChangeBilling; direction: ChangeDirection }
  /**
   * At the end of the paid period, not made in the app: the person asks support, who make it at
   * the provider for the renewal (Stripe's portal schedules these itself). An upgrade waits too
   * when it also goes from yearly to monthly; its yearly price applies now.
   */
  | { when: "renewal"; direction: ChangeDirection }
  /**
   * `same`: the plan and interval it's already on. `unpaid`: a payment is due (past due), so the
   * card is updated first; providers refuse changes then too. `canceling`: canceled with time left,
   * so it's resumed first. Stripe would charge the change and still end the subscription; Paddle
   * refuses it. `givenDays`: a bigger plan while the days left of a plan given by hand are still
   * free: they were given for that plan, so support makes this one.
   */
  | { refused: "same" | "unpaid" | "canceling" | "givenDays" };

/**
 * Decides when a subscription moves to another paid plan or interval:
 *
 * - Upgrades (a higher rank) apply now and are charged now, so nobody uses a plan unpaid.
 * - Monthly to yearly applies now and is charged now: the yearly period starts today, with the
 *   unused part of the month credited (providers restart the period on an interval change).
 * - A monthly subscription moving to a lower rank changes now, with the difference credited on
 *   the next invoice: at most a month's difference, which that invoice uses up.
 * - A yearly subscription moving to a lower rank, or to monthly (even on a higher rank), changes at
 *   the renewal: a credit worth months would wait up to a year to be used, and a cancellation
 *   would strand it.
 * - During a free trial every change applies now and bills nothing; the trial continues. Free days
 *   longer than any trial come from a plan given by hand (`trialDaysFor()`), and don't move to a
 *   plan above it: subscribing to the one given would otherwise get the bigger one free as well.
 *   `grant` is a plan given by hand still in effect: one it includes, for as many days as the
 *   subscription still has, stays free either way.
 */
export function decideChange(
  from: {
    plan: SubscriptionPlanId;
    interval: Interval | null;
    status: string | null;
    cancelAt: Date | null;
    trialEnd?: Date | null;
  },
  to: { plan: PaidPlanId; interval: Interval },
  { grant = null, now = new Date() }: { grant?: PlanGrant | null; now?: Date } = {},
): ChangeDecision {
  // A subscription on a sales-led plan can have no interval of its own; treat it as monthly.
  const fromInterval = from.interval ?? "monthly";
  if (from.plan === to.plan && fromInterval === to.interval) return { refused: "same" };
  if (from.status !== "active" && from.status !== "trialing") return { refused: "unpaid" };
  if (from.cancelAt) return { refused: "canceling" };

  const rankFrom = PLANS[from.plan].rank;
  const rankTo = PLANS[to.plan].rank;
  const direction: ChangeDirection =
    rankTo > rankFrom ||
    (rankTo === rankFrom && fromInterval === "monthly" && to.interval === "yearly")
      ? "upgrade"
      : "downgrade";

  if (from.status === "trialing") {
    const longestTrial = Math.max(PLANS[from.plan].trialDays, PLANS[to.plan].trialDays);
    // A day more, for a provider's clock ahead of this one.
    const daysLeft = from.trialEnd ? trialDaysLeft(from.trialEnd, now) : 0;
    const givenDays = daysLeft > longestTrial + 1;
    const included =
      grant && rankTo <= PLANS[grant.plan].rank && trialDaysLeft(grant.endsAt, now) + 1 >= daysLeft;
    if (rankTo > rankFrom && givenDays && !included) return { refused: "givenDays" };
    return { when: "now", billing: "none", direction };
  }
  if (fromInterval === "yearly" && to.interval === "monthly") {
    return { when: "renewal", direction };
  }
  // A new interval restarts the billing period, which the provider bills at once.
  if (fromInterval !== to.interval) return { when: "now", billing: "now", direction };
  if (direction === "upgrade") return { when: "now", billing: "now", direction };
  return fromInterval === "yearly"
    ? { when: "renewal", direction: "downgrade" }
    : { when: "now", billing: "nextInvoice", direction: "downgrade" };
}
