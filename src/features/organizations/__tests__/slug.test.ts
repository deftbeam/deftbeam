import { describe, expect, it } from "vitest";

import { slugify } from "../slug";

describe("slugify", () => {
  it("lowercases, hyphenates and appends the suffix", () => {
    expect(slugify("Acme Inc.", "abc12")).toBe("acme-inc-abc12");
  });

  it("strips accents and symbols", () => {
    expect(slugify("  Café & Bar!! ", "abc12")).toBe("cafe-bar-abc12");
  });

  it("falls back when nothing usable is left", () => {
    expect(slugify("日本", "abc12")).toBe("org-abc12");
    expect(slugify("!!!", "abc12")).toBe("org-abc12");
  });

  it("caps the readable part at 40 characters without a trailing hyphen", () => {
    const slug = slugify(`${"a".repeat(39)} b`, "abc12");
    expect(slug).toBe(`${"a".repeat(39)}-abc12`);
  });

  it("generates a 5-character suffix by default", () => {
    expect(slugify("Acme")).toMatch(/^acme-[a-z0-9]{5}$/);
  });
});
