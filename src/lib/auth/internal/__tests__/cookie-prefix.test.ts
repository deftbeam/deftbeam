import { describe, expect, it } from "vitest";

import { authCookiePrefix } from "../cookie-prefix";

describe("authCookiePrefix", () => {
  it("names cookies after the port on this computer, so apps on other ports keep their own", () => {
    expect(authCookiePrefix("http://localhost:3000")).toBe("better-auth-3000");
    expect(authCookiePrefix("http://localhost:3001")).toBe("better-auth-3001");
    expect(authCookiePrefix("http://127.0.0.1:3002/")).toBe("better-auth-3002");
    expect(authCookiePrefix("http://localhost")).toBe("better-auth-80");
  });

  it("keeps Better Auth's default everywhere else, so deployed sessions survive", () => {
    expect(authCookiePrefix("https://app.example.com")).toBe("better-auth");
    expect(authCookiePrefix("https://app.example.com:8443")).toBe("better-auth");
  });
});
