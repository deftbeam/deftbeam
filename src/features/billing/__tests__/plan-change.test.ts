import { describe, expect, it } from "vitest";

import { majorUnits, planChangeOutcome } from "../plan-change";

const preview = (chargedNow: number, creditedNow: number) => ({
  currency: "USD",
  chargedNow,
  creditedNow,
  next: null,
});

describe("planChangeOutcome", () => {
  it("is a charge when the new plan costs more for the rest of the period", () => {
    expect(planChangeOutcome(preview(1250, 0))).toEqual({ kind: "charge", amount: 1250 });
  });

  it("is a credit when it costs less", () => {
    expect(planChangeOutcome(preview(0, 800))).toEqual({ kind: "credit", amount: 800 });
  });

  it("nets a charge and a credit into one figure", () => {
    expect(planChangeOutcome(preview(3000, 1900))).toEqual({ kind: "charge", amount: 1100 });
    expect(planChangeOutcome(preview(500, 1900))).toEqual({ kind: "credit", amount: 1400 });
  });

  it("is nothing during a free trial or for an even swap", () => {
    expect(planChangeOutcome(preview(0, 0))).toEqual({ kind: "none" });
    expect(planChangeOutcome(preview(700, 700))).toEqual({ kind: "none" });
  });
});

describe("majorUnits", () => {
  it("follows the currency's decimals", () => {
    expect(majorUnits(1999, "USD")).toBe(19.99);
    expect(majorUnits(1999, "JPY")).toBe(1999);
    expect(majorUnits(12345, "KWD")).toBe(12.345);
  });
});
