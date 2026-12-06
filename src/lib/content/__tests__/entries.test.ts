import { describe, expect, it } from "vitest";
import { z } from "zod";

import { dayOf, newestFirst, parseDetails, showsDrafts, SLUG } from "../entries";
import { rssFeed } from "../feed";

describe("parseDetails", () => {
  const schema = z.object({ title: z.string().min(1), draft: z.boolean().default(false) });

  it("returns the details with their defaults", () => {
    expect(parseDetails(schema, { title: "Hello" }, "en/hello.mdx", "post")).toEqual({
      title: "Hello",
      draft: false,
    });
  });

  it("names the file, the export and the field that's wrong", () => {
    expect(() => parseDetails(schema, { title: "" }, "en/hello.mdx", "entry")).toThrow(
      /en\/hello\.mdx: `export const entry` is invalid[\s\S]*title/,
    );
    expect(() => parseDetails(schema, undefined, "en/missing.mdx", "post")).toThrow(
      /en\/missing\.mdx/,
    );
  });
});

describe("showsDrafts", () => {
  it("shows drafts in development and tests, never in production", () => {
    expect(showsDrafts("development")).toBe(true);
    expect(showsDrafts("test")).toBe(true);
    expect(showsDrafts("production")).toBe(false);
  });
});

describe("newestFirst", () => {
  it("sorts by date, then by address for the same day", () => {
    const entries = [
      { slug: "b", date: "2026-01-02" },
      { slug: "c", date: "2026-03-01" },
      { slug: "a", date: "2026-01-02" },
    ];
    expect(newestFirst(entries).map((entry) => entry.slug)).toEqual(["c", "a", "b"]);
  });
});

describe("SLUG", () => {
  it("allows lowercase words and numbers joined by hyphens", () => {
    expect(SLUG.test("multi-tenant-billing-2")).toBe(true);
    expect(SLUG.test("2026-11-11-a-changelog")).toBe(true);
    for (const bad of ["Hello", "two  words", "-start", "end-", "a_b", "über"]) {
      expect(SLUG.test(bad)).toBe(false);
    }
  });
});

describe("dayOf", () => {
  it("is the named day in UTC", () => {
    expect(dayOf("2026-11-11").toISOString()).toBe("2026-11-11T00:00:00.000Z");
  });
});

describe("rssFeed", () => {
  it("writes an RSS feed, escaping text and leaving out what an item doesn't have", async () => {
    const response = rssFeed({
      title: "News & notes",
      link: "https://example.com/blog",
      description: 'Say "hi"',
      language: "en",
      items: [
        {
          title: "<First>",
          link: "https://example.com/changelog#2026-11-11-first",
          date: "2026-11-11",
          category: "new",
        },
      ],
    });
    expect(response.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8");
    const xml = await response.text();
    expect(xml).toContain("<title>News &#38; notes</title>");
    expect(xml).toContain("<description>Say &#34;hi&#34;</description>");
    expect(xml).toContain("<title>&#60;First&#62;</title>");
    expect(xml).toContain("<category>new</category>");
    expect(xml).toContain("<pubDate>Wed, 11 Nov 2026 00:00:00 GMT</pubDate>");
    expect(xml).not.toContain("dc:creator>");
    expect(xml.match(/<item>/g)).toHaveLength(1);
  });
});
