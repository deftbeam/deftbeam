import type { PlanChangePreview } from "@/lib/billing/types";

// What the plan change confirmation page says about money, from the provider's preview. Pure, so
// the wording's choice is tested without a provider.

export type PlanChangeOutcome =
  { kind: "charge"; amount: number } | { kind: "credit"; amount: number } | { kind: "none" };

/** The net of what's charged and credited now: one figure, so the page never shows both. */
export function planChangeOutcome(preview: PlanChangePreview): PlanChangeOutcome {
  const net = preview.chargedNow - preview.creditedNow;
  if (net > 0) return { kind: "charge", amount: net };
  if (net < 0) return { kind: "credit", amount: -net };
  return { kind: "none" };
}

/** An amount in the currency's smallest unit, as a number of whole units for formatting. */
export function majorUnits(amount: number, currency: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits;
  return amount / 10 ** (digits ?? 2);
}
