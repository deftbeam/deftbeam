// Billing's view of the plans: the plans themselves (prices, limits, trials, currency) are yours
// to edit in src/config/plans.ts, re-exported here with the helpers code needs, so code imports
// everything about plans from @/lib/billing/plans. Safe to import from client components.
//
// Relative imports: next.config.ts loads this file (through the env schema and price-ids.ts),
// and Next's config loader doesn't resolve "@/", so `pnpm build` and `next typegen` would fail.
import {
  CURRENCY,
  PAID_PLAN_IDS,
  type PaidPlanId,
  type Plan,
  PLANS,
  SALES_PLAN_IDS,
  type SalesPlanId,
} from "../../config/plans";

export * from "../../config/plans";

/** How many units of the plan's price the organization pays for: its members, or one. */
export function billableQuantity(plan: Plan, members: number): number {
  return plan.pricing === "perMember" ? Math.max(1, members) : 1;
}

/**
 * How many months paying yearly saves, for "2 months free" beside the prices: 2 when a year costs
 * ten monthly payments. 0 (the pages then claim nothing) unless every priced plan saves the same
 * whole number of months, so the offer is true of whichever plan someone picks. Plans sold by your
 * sales team show no price, so theirs doesn't count.
 */
export function yearlyFreeMonths(
  plans: Pick<Plan, "price">[] = Object.values(PLANS).filter((plan) => !isSalesPlan(plan.id)),
): number {
  const saved = new Set(
    plans.flatMap(({ price }) => (price ? [12 - price.yearly / price.monthly] : [])),
  );
  const [months = 0] = saved;
  return saved.size === 1 && Number.isInteger(months) && months > 0 ? months : 0;
}

export function isPaidPlan(id: string): id is PaidPlanId {
  return (PAID_PLAN_IDS as readonly string[]).includes(id);
}

export function isSalesPlan(id: string): id is SalesPlanId {
  return (SALES_PLAN_IDS as readonly string[]).includes(id);
}

/** How many decimal places `currency` has: 2 for USD and EUR, 0 for JPY and KRW, 3 for KWD. */
export function currencyDigits(currency: string = CURRENCY): number {
  return (
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/**
 * An amount in the currency's smallest unit (what plans, providers and the database hold: cents
 * for USD, yen for JPY) as whole units: 1999 is 19.99 in USD and 1999 in JPY.
 */
export function majorUnits(amount: number, currency: string = CURRENCY): number {
  return amount / 10 ** currencyDigits(currency);
}

/**
 * A display price in the given language's number format, e.g. "$19", "US$19.50" or "¥1,900",
 * from an amount in the currency's smallest unit. Whole amounts show no decimals.
 */
export function formatPrice(amount: number, locale: string, currency: string = CURRENCY): string {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 10 ** digits === 0 ? 0 : digits,
  }).format(majorUnits(amount, currency));
}
