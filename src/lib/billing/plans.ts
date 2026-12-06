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
  SALES_PLAN_IDS,
  type SalesPlanId,
} from "../../config/plans";

export * from "../../config/plans";

/** How many units of the plan's price the organization pays for: its members, or one. */
export function billableQuantity(plan: Plan, members: number): number {
  return plan.pricing === "perMember" ? Math.max(1, members) : 1;
}

export function isPaidPlan(id: string): id is PaidPlanId {
  return (PAID_PLAN_IDS as readonly string[]).includes(id);
}

export function isSalesPlan(id: string): id is SalesPlanId {
  return (SALES_PLAN_IDS as readonly string[]).includes(id);
}

/** A display price in the given language's number format, e.g. "$19" or "US$19". */
export function formatPrice(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
