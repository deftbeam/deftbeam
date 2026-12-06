import { describe, expect, it } from "vitest";

import { entryDate, parseEntryDetails } from "../entry";

describe("entryDate", () => {
  it("is the date the file name starts with", () => {
    expect(entryDate("2026-11-11-dark-mode")).toBe("2026-11-11");
    expect(entryDate("2026-01-02-v2")).toBe("2026-01-02");
  });

  it("is null without a real date and some words after it", () => {
    for (const bad of ["dark-mode", "2026-11-11", "2026-13-01-dark-mode", "2026-11-1-dark-mode"]) {
      expect(entryDate(bad)).toBeNull();
    }
  });
});

describe("parseEntryDetails", () => {
  it("accepts a title, an optional tag and draft, published by default", () => {
    expect(parseEntryDetails({ title: "Dark mode" }, "f")).toEqual({
      title: "Dark mode",
      draft: false,
    });
    expect(parseEntryDetails({ title: "A fix", tag: "fixed", draft: true }, "f")).toEqual({
      title: "A fix",
      tag: "fixed",
      draft: true,
    });
  });

  it("names the file and what's wrong", () => {
    expect(() => parseEntryDetails({ title: "X", tag: "news" }, "en/2026-11-11-x.mdx")).toThrow(
      /en\/2026-11-11-x\.mdx: `export const entry`[\s\S]*tag/,
    );
    expect(() => parseEntryDetails(undefined, "f")).toThrow(/entry/);
  });
});
