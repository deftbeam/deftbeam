import { describe, expect, it } from "vitest";

import {
  DEFAULT_SIGNED_IN_PATH,
  safeCallbackUrl,
  SESSION_ENDED_PATH,
  signedInDestination,
  signUpHref,
  withCallbackUrl,
} from "../callback-url";

describe("signUpHref", () => {
  it("is plain /sign-up for the dashboard", () => {
    expect(signUpHref(DEFAULT_SIGNED_IN_PATH)).toBe("/sign-up");
  });

  it("carries any other destination for signed-in visitors", () => {
    expect(signUpHref("/settings/billing")).toBe("/sign-up?signedIn=%2Fsettings%2Fbilling");
  });
});

describe("signedInDestination", () => {
  const params = (query: string) => new URLSearchParams(query);

  it("follows callbackUrl, then StartLink's destination, then the dashboard", () => {
    expect(signedInDestination(params("callbackUrl=%2Fprojects"))).toBe("/projects");
    expect(signedInDestination(params("signedIn=%2Fsettings%2Fbilling"))).toBe("/settings/billing");
    expect(signedInDestination(params(""))).toBe(DEFAULT_SIGNED_IN_PATH);
  });

  it("never leaves the site", () => {
    expect(signedInDestination(params("callbackUrl=https%3A%2F%2Fevil.example"))).toBe(
      DEFAULT_SIGNED_IN_PATH,
    );
    expect(signedInDestination(params("signedIn=%2F%2Fevil.example"))).toBe(DEFAULT_SIGNED_IN_PATH);
    expect(signedInDestination(params("callbackUrl=%2F%09%2Fevil.example"))).toBe(
      DEFAULT_SIGNED_IN_PATH,
    );
    // Dots resolve away, leaving "//evil.example" as the path of a redirect.
    for (const path of ["/a/..//evil.example", "/.//evil.example", "/%2e%2e//evil.example"]) {
      expect(signedInDestination(new URLSearchParams({ callbackUrl: path }))).toBe(
        DEFAULT_SIGNED_IN_PATH,
      );
    }
    // Resolves to "// evil.example", no valid host at all: it used to throw.
    expect(signedInDestination(params("callbackUrl=%2F%09%2F%20evil.example"))).toBe(
      DEFAULT_SIGNED_IN_PATH,
    );
  });

  it("shows the form when the guards sent the visitor because their session ended", () => {
    expect(signedInDestination(new URL(SESSION_ENDED_PATH, "http://x").searchParams)).toBeNull();
  });
});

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
    // URL parsing drops tabs and newlines, so these read as "//evil.example" in the end.
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/\t\\evil.example",
  ])("rejects %j", (value) => {
    expect(safeCallbackUrl(value)).toBe(DEFAULT_SIGNED_IN_PATH);
  });
});
