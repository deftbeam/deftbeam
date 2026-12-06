import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { magicLink } from "better-auth/plugins";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CAPTCHA_ENDPOINTS, captchaPlugins, captchaWidget } from "../captcha";

const BASE_URL = "http://localhost:3000";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const turnstile = {
  CAPTCHA_PROVIDER: "turnstile",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET_KEY: "secret-key",
  DEMO_MODE: false,
} as const;

// The real plugin in front of Better Auth's real endpoints, with the database in memory: what a
// bot's request meets before reaching sign-up or sign-in.
function authWith(env: Parameters<typeof captchaPlugins>[0]) {
  return betterAuth({
    baseURL: BASE_URL,
    secret: "a-test-secret-that-is-long-enough-for-better-auth",
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    emailAndPassword: { enabled: true, sendResetPassword: async () => {} },
    plugins: [magicLink({ sendMagicLink: async () => {} }), ...captchaPlugins(env)],
    logger: { disabled: true },
  });
}

function post(path: string, headers: Record<string, string> = {}) {
  return new Request(`${BASE_URL}/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE_URL, ...headers },
    body: JSON.stringify({
      name: "Bot",
      email: "bot@example.com",
      password: "a long enough password",
      redirectTo: "/reset-password",
    }),
  });
}

/** Turnstile's siteverify answering `success`; other requests fail the test. */
function stubSiteverify(success: boolean) {
  const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== SITEVERIFY) throw new Error(`unexpected request to ${url}`);
    return Response.json(
      success ? { success: true } : { success: false, "error-codes": ["invalid-input-response"] },
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bot protection on the auth endpoints", () => {
  it.each(CAPTCHA_ENDPOINTS)("%s refuses a request without a token", async (path) => {
    const fetch = stubSiteverify(true);
    const response = await authWith(turnstile).handler(post(path));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "MISSING_RESPONSE" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(CAPTCHA_ENDPOINTS)("%s refuses a token the provider rejects", async (path) => {
    const fetch = stubSiteverify(false);
    const response = await authWith(turnstile).handler(
      post(path, { "x-captcha-response": "forged" }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "VERIFICATION_FAILED" });
    // Checked with the secret, never trusted from the browser.
    const body = JSON.parse(String(fetch.mock.calls[0]![1]?.body));
    expect(body).toMatchObject({ secret: "secret-key", response: "forged" });
  });

  it.each(CAPTCHA_ENDPOINTS)("%s goes through with a token the provider accepts", async (path) => {
    stubSiteverify(true);
    const response = await authWith(turnstile).handler(post(path, { "x-captcha-response": "ok" }));
    // The endpoint itself answered (a new account, an unknown one's 401, "email sent").
    const body = await response.json();
    expect(["MISSING_RESPONSE", "VERIFICATION_FAILED", "UNKNOWN_ERROR"]).not.toContain(body?.code);
    expect(response.status).toBeLessThan(500);
  });

  it("leaves the other endpoints alone", async () => {
    const fetch = stubSiteverify(true);
    const response = await authWith(turnstile).handler(
      new Request(`${BASE_URL}/api/auth/get-session`),
    );
    expect(response.status).toBe(200);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("is off with CAPTCHA_PROVIDER=none, and in the public demo", async () => {
    const off = [
      { ...turnstile, CAPTCHA_PROVIDER: "none" },
      { ...turnstile, DEMO_MODE: true },
    ] as const;
    for (const env of off) {
      expect(captchaPlugins(env)).toEqual([]);
      expect(captchaWidget(env)).toBeNull();
    }
    stubSiteverify(true);
    const response = await authWith(off[0]).handler(post("/sign-in/email"));
    expect(response.status).toBe(401); // no such account: the endpoint itself answered
  });

  it("gives the forms the site key, never the secret", () => {
    expect(captchaWidget(turnstile)).toEqual({ provider: "turnstile", siteKey: "site-key" });
  });
});
