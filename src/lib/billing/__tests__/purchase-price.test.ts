import { describe, expect, it } from "vitest";

import { paidAmount } from "../purchase-price";

describe("paidAmount", () => {
  it("takes the tax out of the total, as numbers or as text", () => {
    expect(paidAmount(1210, 210, "eur")).toEqual({ amountCents: 1000, currency: "EUR" });
    expect(paidAmount("1210", "210", "EUR")).toEqual({ amountCents: 1000, currency: "EUR" });
    expect(paidAmount(1000, null, "usd")).toEqual({ amountCents: 1000, currency: "USD" });
  });

  it("keeps a free purchase as 0, not as unknown", () => {
    expect(paidAmount(0, 0, "usd")).toEqual({ amountCents: 0, currency: "USD" });
  });

  it("is null when the provider gave no usable amount", () => {
    expect(paidAmount(null, 0, "usd")).toBeNull();
    expect(paidAmount(undefined, undefined, "usd")).toBeNull();
    expect(paidAmount(1000, 0, null)).toBeNull();
    expect(paidAmount("a lot", 0, "usd")).toBeNull();
    expect(paidAmount(100, 200, "usd")).toBeNull();
  });
});
