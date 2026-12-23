import { site } from "../../../config/site";
import messages from "../../../i18n/messages/en/core.json";

import {
  CURRENCY,
  INTERVALS,
  majorUnits,
  PAID_PLAN_IDS,
  PLANS,
  type Interval,
  type PaidPlanId,
} from "../plans";

// Every price the app needs from the payment provider, built from config/plans.ts: what
// `pnpm billing:setup` creates or finds (docs/billing.md, "Setting up the prices"). Plain
// TypeScript with relative imports, for the script.

export type CatalogPrice = {
  /** Stable name: Stripe's lookup key, Paddle's custom data. Unique in the provider account. */
  key: string;
  /** Its variable without the provider's prefix: PRO_MONTHLY for STRIPE_PRICE_PRO_MONTHLY. */
  variable: string;
  /** `plan`: the plan it sells, written on the product (PRODUCT_PLAN_KEY in ./price-ids). */
  product: { key: string; name: string; description?: string; plan?: PaidPlanId };
  /**
   * In the smallest unit of `CURRENCY` (cents for USD, yen for JPY): the price of one unit (one
   * member, for a per-member plan).
   */
  amountCents: number;
  /** null for a one-time price. */
  interval: "month" | "year" | null;
  /** Free days before the first payment, on providers whose prices carry the trial (Paddle). */
  trialDays?: number;
  /** Only for these providers; every provider when unset. */
  providers?: readonly string[];
};

/** A short name for the product, to keep its prices apart from others in the same account. */
export const CATALOG_PREFIX = site.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");

const INTERVAL: Record<Interval, "month" | "year"> = { monthly: "month", yearly: "year" };

/** The paid plans, monthly and yearly. */
export function planPrices(): CatalogPrice[] {
  return PAID_PLAN_IDS.flatMap((id) =>
    INTERVALS.map((interval) => ({
      key: `${CATALOG_PREFIX}_${id}_${interval}`,
      variable: `${id}_${interval}`.toUpperCase(),
      product: {
        key: `${CATALOG_PREFIX}_${id}`,
        name: `${site.name} ${messages.plans[id].name}`,
        description: messages.plans[id].description,
        plan: id,
      },
      amountCents: PLANS[id].price![interval],
      interval: INTERVAL[interval],
    })),
  );
}

/**
 * Prices features add (credit packs, overage, trial prices), each a function of nothing so it
 * reads the current plans. Empty in a fresh copy.
 */
export const catalogExtensions: (() => CatalogPrice[])[] = [];

/** Everything to set up for `provider`. */
export function billingCatalog(provider: string): CatalogPrice[] {
  return [...planPrices(), ...catalogExtensions.flatMap((prices) => prices())].filter(
    (price) => !price.providers || price.providers.includes(provider),
  );
}

/** "$19.00 / month" (or "¥1,900 / month" in JPY), for messages and the provider's price names. */
export function describePrice(
  amount: number,
  interval: CatalogPrice["interval"],
  currency: string = CURRENCY,
) {
  const text = new Intl.NumberFormat("en", { style: "currency", currency }).format(
    majorUnits(amount, currency),
  );
  return `${text}${interval ? ` / ${interval}` : " once"}`;
}
