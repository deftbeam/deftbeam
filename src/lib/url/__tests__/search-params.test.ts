import { describe, expect, it } from "vitest";
import { z } from "zod";

import { buildHref, firstParam, parseSearchParams } from "../search-params";

describe("search-params helpers", () => {
  it("normalizes single, repeated and missing search params", () => {
    expect(firstParam("abc")).toBe("abc");
    expect(firstParam(["first", "second"])).toBe("first");
    expect(firstParam(undefined)).toBe("");
    expect(firstParam([])).toBe("");
  });

  it("drops NUL characters, which PostgreSQL refuses in a search", () => {
    expect(firstParam("ac\0me")).toBe("acme");
    expect(firstParam(["\0", "second"])).toBe("");
  });

  it("omits empty parameters and appends an optional anchor", () => {
    expect(buildHref("/projects")).toBe("/projects");
    expect(buildHref("/projects", { q: "", page: undefined, status: null })).toBe("/projects");
    expect(buildHref("/projects", { q: "robot", page: 2 }, "results")).toBe(
      "/projects?q=robot&page=2#results",
    );
    expect(buildHref("/projects", { q: undefined }, "#results")).toBe("/projects#results");
  });

  const schema = z.object({
    q: z.string().trim().catch(""),
    status: z.enum(["all", "banned", "staff"]).catch("all"),
  });

  it("parses search params into typed values, one per key", () => {
    expect(parseSearchParams(schema, { q: " acme ", status: ["banned", "staff"] })).toEqual({
      q: "acme",
      status: "banned",
    });
  });

  it("falls back for missing, empty and unknown values instead of failing", () => {
    expect(parseSearchParams(schema, {})).toEqual({ q: "", status: "all" });
    expect(parseSearchParams(schema, { q: "", status: "" })).toEqual({ q: "", status: "all" });
    expect(parseSearchParams(schema, { status: "<script>" })).toEqual({ q: "", status: "all" });
  });
});
