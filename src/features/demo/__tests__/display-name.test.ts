import { describe, expect, it } from "vitest";

import { nameFromEmail } from "../display-name";

describe("nameFromEmail", () => {
  it("turns the address's name part into words, without its plus tag", () => {
    expect(nameFromEmail("diego.alvarez+3f2a@example.com")).toBe("Diego Alvarez");
    expect(nameFromEmail("sam_lee-ops@example.com")).toBe("Sam Lee Ops");
    expect(nameFromEmail("wei@example.com")).toBe("Wei");
  });

  it("falls back to the address when there's no name part", () => {
    expect(nameFromEmail("+tag@example.com")).toBe("+tag@example.com");
  });
});
