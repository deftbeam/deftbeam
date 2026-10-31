import { isSalesPlan, type Interval, type PaidPlanId, type SalesPlanId } from "./plans";

/** The provider's price ID for each paid plan and interval (from the provider's price variables). */
export type PriceIds = Record<PaidPlanId, Record<Interval, string>>;

/** Finds which plan and interval a provider's price ID belongs to. */
export function planForPrice(prices: PriceIds, priceId: string) {
  for (const [plan, intervals] of Object.entries(prices) as [
    PaidPlanId,
    Record<Interval, string>,
  ][]) {
    for (const [interval, id] of Object.entries(intervals) as [Interval, string][]) {
      if (id === priceId) return { plan, interval };
    }
  }
  return null;
}

/** The prices of plans sold by your sales team, each mapped to its plan (SALES_PLAN_IDS). */
export type SalesPrices = Partial<Record<string, SalesPlanId>>;

/**
 * Reads a sales prices variable: `price_123=enterprise,price_456=enterprise`. Returns null when
 * an entry is malformed or names a plan that isn't in SALES_PLAN_IDS, so the environment check
 * refuses it at startup instead of a webhook failing later.
 */
export function parseSalesPrices(value: string | undefined): SalesPrices | null {
  const prices: SalesPrices = {};
  for (const entry of (value ?? "").split(",")) {
    if (!entry.trim()) continue;
    const [priceId, plan, ...rest] = entry.split("=").map((part) => part.trim());
    if (!priceId || !plan || rest.length > 0 || !isSalesPlan(plan)) return null;
    prices[priceId] = plan;
  }
  return prices;
}

/** The sales-led plan a price belongs to, with the interval the provider bills it at. */
export function salesPlanForPrice(prices: SalesPrices, priceId: string, interval: Interval) {
  const plan = prices[priceId];
  return plan ? { plan, interval } : null;
}
