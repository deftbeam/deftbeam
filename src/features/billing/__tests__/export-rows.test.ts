import { describe, expect, it } from "vitest";

import { cleanRows } from "@/lib/data-export/write";

import { purchaseRows, subscriptionRows } from "../export-rows";

const at = new Date("2026-01-02T03:04:05Z");

describe("billing in an organization's export", () => {
  it("gives the plan, its state and dates, never the provider's IDs", () => {
    const stored = {
      organizationId: "org_1",
      provider: "stripe",
      customerId: "cus_secret123",
      subscriptionId: "sub_secret456",
      plan: "pro",
      interval: "month",
      status: "active",
      quantity: 1,
      currentPeriodEnd: at,
      cancelAt: null,
      trialEnd: null,
      createdAt: at,
      updatedAt: at,
    };
    const rows = cleanRows(subscriptionRows(stored));
    expect(rows).toEqual([
      {
        provider: "stripe",
        plan: "pro",
        interval: "month",
        status: "active",
        quantity: 1,
        currentPeriodEnd: at.toISOString(),
        cancelsAt: null,
        trialEnd: null,
        since: at.toISOString(),
      },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/cus_|sub_|org_1/);
  });

  it("is empty for an organization that never started checkout", () => {
    expect(subscriptionRows(null)).toEqual([]);
  });

  it("lists one-time purchases with their refunds, without the provider's purchase ID", () => {
    const stored = {
      id: "cs_test_secret789",
      organizationId: "org_1",
      provider: "stripe",
      product: "credits",
      units: 500,
      amountCents: 1900,
      currency: "USD",
      createdAt: at,
      refundedAt: at,
      refundReason: "refund",
    };
    const rows = cleanRows(purchaseRows([stored]));
    expect(rows).toEqual([
      {
        product: "credits",
        units: 500,
        amountCents: 1900,
        currency: "USD",
        purchasedAt: at.toISOString(),
        refundedAt: at.toISOString(),
        refundReason: "refund",
      },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/cs_test|org_1/);
  });
});
