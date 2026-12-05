import { describe, expect, it } from "vitest";

import { isDemoAddress } from "./demo-address";

describe("isDemoAddress", () => {
  it("takes made-up example.com addresses only (bug list 2026-12-05)", () => {
    expect(isDemoAddress("sam.lee+1@example.com")).toBe(true);
    expect(isDemoAddress(" Sam@Example.COM ")).toBe(true);
    expect(isDemoAddress("someone@gmail.com")).toBe(false);
    expect(isDemoAddress("someone@example.com.evil.io")).toBe(false);
    expect(isDemoAddress("someone@notexample.com")).toBe(false);
  });
});
