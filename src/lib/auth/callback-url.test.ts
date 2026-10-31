import { describe, expect, it } from "vitest";

import { DEFAULT_SIGNED_IN_PATH, safeCallbackUrl, withCallbackUrl } from "./callback-url";

describe("withCallbackUrl", () => {
  it("omits the default destination", () => {
    expect(withCallbackUrl("/sign-up", DEFAULT_SIGNED_IN_PATH)).toBe("/sign-up");
  });

  it("encodes any other destination", () => {
    expect(withCallbackUrl("/sign-up", "/accept-invitation/abc?x=1")).toBe(
      "/sign-up?callbackUrl=%2Faccept-invitation%2Fabc%3Fx%3D1",
    );
  });
});

describe("safeCallbackUrl", () => {
  it("keeps same-site paths, including query strings", () => {
    expect(safeCallbackUrl("/settings")).toBe("/settings");
    expect(safeCallbackUrl("/dashboard?tab=billing")).toBe("/dashboard?tab=billing");
  });

  it.each([null, undefined, ""])("falls back to the default for %j", (value) => {
    expect(safeCallbackUrl(value)).toBe(DEFAULT_SIGNED_IN_PATH);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "dashboard",
  ])("rejects %s", (value) => {
    expect(safeCallbackUrl(value)).toBe(DEFAULT_SIGNED_IN_PATH);
  });
});
