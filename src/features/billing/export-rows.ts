import type { ExportRow } from "@/lib/data-export/types";

// The fields an organization's export takes from its billing: the plan, its state and dates,
// and one-time purchases with their refunds. Never the payment provider's IDs for the customer,
// subscription or purchase. Invoices and payment history are in the provider's portal
// (Settings > Billing). Plain functions, tested in ./__tests__/export-rows.test.ts.

export function subscriptionRows(
  account: {
    provider: string;
    plan: string;
    interval: string | null;
    status: string | null;
    quantity: number;
    currentPeriodEnd: Date | null;
    cancelAt: Date | null;
    trialEnd: Date | null;
    createdAt: Date;
  } | null,
): ExportRow[] {
  if (!account) return [];
  return [
    {
      provider: account.provider,
      plan: account.plan,
      interval: account.interval,
      status: account.status,
      quantity: account.quantity,
      currentPeriodEnd: account.currentPeriodEnd,
      cancelsAt: account.cancelAt,
      trialEnd: account.trialEnd,
      since: account.createdAt,
    },
  ];
}

export function purchaseRows(
  purchases: {
    product: string;
    units: number;
    amountCents: number | null;
    currency: string | null;
    createdAt: Date;
    refundedAt: Date | null;
    refundReason: string | null;
  }[],
): ExportRow[] {
  return purchases.map((purchase) => ({
    product: purchase.product,
    units: purchase.units,
    // After discounts, before tax, in the currency's smallest unit.
    amountCents: purchase.amountCents,
    currency: purchase.currency,
    purchasedAt: purchase.createdAt,
    refundedAt: purchase.refundedAt,
    refundReason: purchase.refundReason,
  }));
}
