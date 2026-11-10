import { describe, expect, it } from "vitest";

import { newestFirst, parsePostDetails, readingMinutes, showsDrafts, SLUG } from "./post";

const valid = {
  title: "Hello",
  description: "A first post.",
  date: "2026-11-10",
  author: "Ada",
};

describe("parsePostDetails", () => {
  it("accepts a post's details and makes it published by default", () => {
    expect(parsePostDetails(valid, "en/hello.mdx")).toEqual({ ...valid, draft: false });
    expect(parsePostDetails({ ...valid, draft: true, image: "/blog/a.png" }, "x").draft).toBe(true);
  });

  it("names the file and the field that's wrong", () => {
    expect(() => parsePostDetails({ ...valid, date: "10/11/2026" }, "en/hello.mdx")).toThrow(
      /en\/hello\.mdx[\s\S]*date/,
    );
    expect(() => parsePostDetails({ ...valid, title: " " }, "f")).toThrow(/title/);
    expect(() => parsePostDetails({ ...valid, image: "a.png" }, "f")).toThrow(/image/);
    expect(() => parsePostDetails(undefined, "en/missing.mdx")).toThrow(/en\/missing\.mdx/);
  });
});

describe("showsDrafts", () => {
  it("shows drafts in development and tests, never in production", () => {
    expect(showsDrafts("development")).toBe(true);
    expect(showsDrafts("test")).toBe(true);
    expect(showsDrafts("production")).toBe(false);
  });
});

describe("readingMinutes", () => {
  it("counts words, without the post's details", () => {
    const details = `export const post = {\n  title: "${"word ".repeat(500)}",\n};\n`;
    expect(readingMinutes(`${details}\n${"word ".repeat(440)}`)).toBe(2);
    expect(readingMinutes("Short.")).toBe(1);
  });

  it("counts Chinese by characters", () => {
    expect(readingMinutes("中".repeat(1200))).toBe(3);
  });
});

describe("newestFirst", () => {
  it("sorts by date, then by address for the same day", () => {
    const posts = [
      { slug: "b", date: "2026-01-02" },
      { slug: "c", date: "2026-03-01" },
      { slug: "a", date: "2026-01-02" },
    ];
    expect(newestFirst(posts).map((post) => post.slug)).toEqual(["c", "a", "b"]);
  });
});

describe("SLUG", () => {
  it("allows lowercase words joined by hyphens", () => {
    expect(SLUG.test("multi-tenant-billing-2")).toBe(true);
    for (const bad of ["Hello", "two  words", "-start", "end-", "a_b", "über"]) {
      expect(SLUG.test(bad)).toBe(false);
    }
  });
});
