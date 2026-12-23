import {
  isSalesPlan,
  SUBSCRIPTION_PLAN_IDS,
  type Interval,
  type PaidPlanId,
  type SalesPlanId,
  type SubscriptionPlanId,
} from "../plans";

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

/** The key `pnpm billing:setup` writes a plan's ID under, on the plan's product at the provider. */
export const PRODUCT_PLAN_KEY = "plan_id";

/**
 * The plan a product says it is (`PRODUCT_PLAN_KEY`), with the interval the provider bills. A
 * replaced price keeps its subscribers but leaves the environment, so this is what still tells
 * their plan: the product stays the same when its price changes.
 */
export function planForProduct(planId: unknown, interval: Interval) {
  const plan = SUBSCRIPTION_PLAN_IDS.find((id: SubscriptionPlanId) => id === planId);
  return plan ? { plan, interval } : null;
}

/**
 * The prices of plans sold by your sales team, each mapped to its plan (SALES_PLAN_IDS). A key is a
 * price ID or a product ID: one product can hold every customer's negotiated price.
 */
export type SalesPrices = Partial<Record<string, SalesPlanId>>;

/**
 * Reads a sales prices variable: `price_123=enterprise,price_456=enterprise`, or a product for all
 * its prices: `prod_123=enterprise` (Stripe), `pro_123=enterprise` (Paddle). Returns null when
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

/**
 * The sales-led plan a price belongs to, with the interval the provider bills it at: its own entry,
 * else its product's, so a new deal's price on an existing Enterprise product needs no settings
 * change and no restart.
 */
export function salesPlanForPrice(
  prices: SalesPrices,
  priceId: string,
  interval: Interval,
  productId?: string | null,
) {
  const plan = prices[priceId] ?? (productId ? prices[productId] : undefined);
  return plan ? { plan, interval } : null;
}
