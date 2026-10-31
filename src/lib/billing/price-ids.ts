import type { Interval, PaidPlanId } from "./plans";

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
