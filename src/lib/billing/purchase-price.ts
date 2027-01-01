import { CURRENCY } from "./plans";
import type { PaidAmount, PurchaseProduct } from "./types";

/**
 * What a purchase cost before tax, from the provider's total after discounts and the tax in it; null
 * when it gave no usable amount, which never stops a paid purchase from being recorded.
 */
export function paidAmount(
  total: number | string | null | undefined,
  tax: number | string | null | undefined,
  currency: string | null | undefined,
): PaidAmount | null {
  if (total === null || total === undefined || !currency) return null;
  const amountCents = Number(total) - Number(tax ?? 0);
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) return null;
  return { amountCents, currency: currency.toUpperCase() };
}

/** A one-time product's price as the provider has it, read just before checkout. */
export type ProviderPrice = {
  id: string;
  /** Its amount in minor units; null when it has no fixed amount (tiered, pay what you want). */
  cents: number | null;
  currency: string;
  recurring: boolean;
};

/**
 * Refuses a one-time checkout whose provider price isn't the price the app showed for the
 * product. A price variable holding another product's price (a slip between environment
 * variables) would otherwise charge the buyer a different amount than the page said. It runs
 * before anything is created at the provider, so nothing can be paid; the caller reports it.
 */
export function checkPurchasePrice(product: PurchaseProduct, price: ProviderPrice): void {
  const currency = price.currency.toUpperCase();
  let problem: string | null = null;
  if (price.recurring) {
    problem = "is a recurring price";
  } else if (price.cents === null || !Number.isSafeInteger(price.cents) || price.cents < 0) {
    problem = "has no fixed amount";
  } else if (price.cents !== product.priceCents || currency !== CURRENCY.toUpperCase()) {
    problem = `bills ${price.cents} ${currency} minor units`;
  }
  if (!problem) return;
  throw new Error(
    `The price ${price.id} configured for ${product.id} ${problem}, but the app shows ` +
      `${product.priceCents} ${CURRENCY.toUpperCase()} minor units, paid once. No checkout was ` +
      `opened: point the product's price ID at its own price, or make priceCents match it.`,
  );
}
