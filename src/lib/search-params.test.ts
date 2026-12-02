import { describe, expect, it } from "vitest";

import { buildHref, firstParam } from "./search-params";

describe("search-params helpers", () => {
  it("normalizes single, repeated and missing search params", () => {
    expect(firstParam("abc")).toBe("abc");
    expect(firstParam(["first", "second"])).toBe("first");
    expect(firstParam(undefined)).toBe("");
    expect(firstParam([])).toBe("");
  });

  it("omits empty parameters and appends an optional anchor", () => {
    expect(buildHref("/projects")).toBe("/projects");
    expect(buildHref("/projects", { q: "", page: undefined, status: null })).toBe("/projects");
    expect(buildHref("/projects", { q: "robot", page: 2 }, "results")).toBe(
      "/projects?q=robot&page=2#results",
    );
    expect(buildHref("/projects", { q: undefined }, "#results")).toBe("/projects#results");
  });
});
