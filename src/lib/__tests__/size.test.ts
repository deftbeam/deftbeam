import { describe, expect, it } from "vitest";

import { sizeUnit } from "../size";

const MB = 1024 * 1024;

describe("sizeUnit", () => {
  it("picks the largest fitting unit", () => {
    expect(sizeUnit(2 * 1024)).toEqual({ value: 2, unit: "kilobyte" });
    expect(sizeUnit(25 * MB)).toEqual({ value: 25, unit: "megabyte" });
    expect(sizeUnit(10 * 1024 * MB)).toEqual({ value: 10, unit: "gigabyte" });
    expect(sizeUnit(1024 * 1024 * MB)).toEqual({ value: 1, unit: "terabyte" });
  });
});
