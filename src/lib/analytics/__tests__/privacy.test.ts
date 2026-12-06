import { describe, expect, it } from "vitest";

import {
  anonymousId,
  cleanPath,
  cleanProperties,
  declinesTracking,
  referringDomain,
} from "../privacy";

describe("cleanProperties", () => {
  it("drops properties whose names suggest personal data", () => {
    expect(
      cleanProperties({
        email: "ada@example.com",
        ownerEmail: "ada@example.com",
        user_name: "Ada",
        fileName: "plans.pdf",
        ip: "203.0.113.7",
        apiToken: "t",
        $ip: "203.0.113.7",
        plan: "pro",
        role: "admin",
      }),
    ).toEqual({ plan: "pro", role: "admin" });
  });

  it("keeps words that only contain a personal word", () => {
    expect(cleanProperties({ description: "x", membership: "y", nameless: "z" })).toEqual({
      description: "x",
      membership: "y",
      nameless: "z",
    });
  });

  it("keeps PostHog's own properties and plain values only", () => {
    expect(
      cleanProperties({
        $pathname: "/pricing",
        $current_url: "http://localhost:3000/pricing",
        count: 3,
        paid: true,
        empty: null,
        nested: { email: "ada@example.com" },
        list: ["a"],
      }),
    ).toEqual({
      $pathname: "/pricing",
      $current_url: "http://localhost:3000/pricing",
      count: 3,
      paid: true,
      empty: null,
    });
  });
});

describe("cleanPath", () => {
  it("drops the query string and fragment, which can hold tokens", () => {
    expect(cleanPath("/reset-password?token=s3cret#top")).toBe("/reset-password");
    expect(cleanPath("/zh/projects/abc")).toBe("/zh/projects/abc");
  });

  it("refuses anything that isn't a path on this site", () => {
    expect(cleanPath("https://example.com/")).toBeUndefined();
    expect(cleanPath("//example.com/")).toBeUndefined();
    expect(cleanPath(`/${"a".repeat(600)}`)).toBeUndefined();
  });
});

describe("referringDomain", () => {
  const app = "http://localhost:3000";

  it("keeps only another site's host", () => {
    expect(referringDomain("https://news.ycombinator.com/item?id=1", app)).toBe(
      "news.ycombinator.com",
    );
  });

  it("is nothing for this site, empty or broken referrers", () => {
    expect(referringDomain("http://localhost:3000/pricing", app)).toBeUndefined();
    expect(referringDomain("", app)).toBeUndefined();
    expect(referringDomain("not a url", app)).toBeUndefined();
  });
});

describe("anonymousId", () => {
  const visitor = { ip: "203.0.113.7", userAgent: "Firefox" };
  const secret = "x".repeat(32);
  const day = new Date("2026-11-11T08:00:00Z");

  it("is the same for one visitor all day, and contains neither address nor browser", () => {
    const id = anonymousId(visitor, secret, day);
    expect(anonymousId(visitor, secret, new Date("2026-11-11T23:59:00Z"))).toBe(id);
    expect(id).toMatch(/^anon_[\w-]{32}$/);
    expect(id).not.toContain("203");
  });

  it("changes the next day, for another visitor and with another secret", () => {
    const id = anonymousId(visitor, secret, day);
    expect(anonymousId(visitor, secret, new Date("2026-11-12T00:00:00Z"))).not.toBe(id);
    expect(anonymousId({ ...visitor, ip: "203.0.113.8" }, secret, day)).not.toBe(id);
    expect(anonymousId(visitor, "y".repeat(32), day)).not.toBe(id);
  });
});

describe("declinesTracking", () => {
  it("honors Do Not Track and Global Privacy Control", () => {
    expect(declinesTracking(new Headers({ dnt: "1" }))).toBe(true);
    expect(declinesTracking(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(declinesTracking(new Headers({ dnt: "0" }))).toBe(false);
    expect(declinesTracking(new Headers())).toBe(false);
  });
});
