import { describe, expect, it } from "vitest";

import { CURRENCY, currencyDigits, formatPrice, majorUnits, yearlyFreeMonths } from "../plans";

// Amounts are in the currency's smallest unit everywhere (plans, providers, the database); only
// display turns them into whole units, by the currency's own decimals.

describe("currencyDigits and majorUnits", () => {
  it("follow each currency's decimals", () => {
    expect([currencyDigits("USD"), currencyDigits("EUR")]).toEqual([2, 2]);
    expect([currencyDigits("JPY"), currencyDigits("KRW")]).toEqual([0, 0]);
    expect(currencyDigits("KWD")).toBe(3);
    expect(majorUnits(1999, "USD")).toBe(19.99);
    expect(majorUnits(1999, "EUR")).toBe(19.99);
    expect(majorUnits(1999, "JPY")).toBe(1999);
    expect(majorUnits(12345, "KWD")).toBe(12.345);
  });

  it("default to the plans' currency", () => {
    expect(majorUnits(1999)).toBe(majorUnits(1999, CURRENCY));
  });
});

describe("yearlyFreeMonths", () => {
  const plan = (monthly: number, yearly: number) => ({ price: { monthly, yearly } });

  it("counts the months a yearly price saves, leaving out plans without a price", () => {
    expect(yearlyFreeMonths([{ price: null }, plan(1900, 19000), plan(4900, 49000)])).toBe(2);
    expect(yearlyFreeMonths([plan(1000, 11000)])).toBe(1);
  });

  it("claims nothing when plans save differently, or not a whole number of months", () => {
    expect(yearlyFreeMonths([plan(1900, 19000), plan(4900, 53900)])).toBe(0);
    expect(yearlyFreeMonths([plan(1900, 19900)])).toBe(0);
    expect(yearlyFreeMonths([plan(1900, 22800)])).toBe(0);
    expect(yearlyFreeMonths([plan(1900, 24700)])).toBe(0);
    expect(yearlyFreeMonths([{ price: null }])).toBe(0);
  });
});

describe("formatPrice", () => {
  it("shows whole amounts without decimals, and the rest with the currency's", () => {
    expect(formatPrice(1900, "en", "USD")).toBe("$19");
    expect(formatPrice(1950, "en", "USD")).toBe("$19.50");
    expect(formatPrice(1900, "en", "EUR")).toBe("€19");
  });

  it("shows a zero-decimal currency at its face value, not a hundredth of it", () => {
    expect(formatPrice(1900, "en", "JPY")).toBe("¥1,900");
    expect(formatPrice(29000, "en", "KRW")).toBe("₩29,000");
  });

  it("formats in the plans' currency by default", () => {
    expect(formatPrice(1900, "en")).toBe(formatPrice(1900, "en", CURRENCY));
  });
});
