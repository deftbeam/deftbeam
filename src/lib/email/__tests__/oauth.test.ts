// @vitest-environment node
import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  authorizationUrl,
  CALLBACK_PATH,
  exchangeCode,
  oauthProvider,
  pkcePair,
  waitForCallback,
} from "../oauth";

const urlOptions = {
  clientId: "client-id",
  redirectUri: `http://localhost:3999${CALLBACK_PATH}`,
  state: "state-1",
  codeChallenge: "challenge-1",
};

describe("oauthProvider", () => {
  it("asks Google for full Gmail access and a refresh token", () => {
    const url = new URL(authorizationUrl(oauthProvider("google"), urlOptions));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: "http://localhost:3999/oauth/callback",
      response_type: "code",
      scope: "https://mail.google.com/",
      state: "state-1",
      code_challenge: "challenge-1",
      code_challenge_method: "S256",
      access_type: "offline",
      prompt: "consent",
    });
    expect(oauthProvider("google").env).toEqual({ SMTP_SERVICE: "gmail" });
  });

  it("uses the Microsoft tenant's endpoints and SMTP scope", () => {
    const provider = oauthProvider("microsoft", "contoso.onmicrosoft.com");
    const url = new URL(authorizationUrl(provider, { ...urlOptions, loginHint: "me@contoso.com" }));
    expect(url.origin + url.pathname).toBe(
      "https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/v2.0/authorize",
    );
    expect(url.searchParams.get("scope")).toBe(
      "https://outlook.office.com/SMTP.Send offline_access",
    );
    expect(url.searchParams.get("login_hint")).toBe("me@contoso.com");
    expect(provider.env).toEqual({
      SMTP_SERVICE: "outlook365",
      SMTP_OAUTH_TOKEN_URL:
        "https://login.microsoftonline.com/contoso.onmicrosoft.com/oauth2/v2.0/token",
      SMTP_OAUTH_SCOPE: "https://outlook.office.com/SMTP.Send offline_access",
    });
    expect(oauthProvider("microsoft", "consumers").env.SMTP_SERVICE).toBe("hotmail");
  });

  it("rejects unknown providers and tenants that aren't a name or ID", () => {
    expect(() => oauthProvider("yahoo")).toThrow(/google or microsoft/);
    expect(() => oauthProvider("microsoft", "evil.com/x?")).toThrow(/tenant/);
  });
});

describe("pkcePair", () => {
  it("derives the challenge as the SHA-256 of the verifier", () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect(pkcePair().verifier).not.toBe(verifier);
  });
});

describe("exchangeCode", () => {
  afterEach(() => vi.unstubAllGlobals());

  const exchange = {
    clientId: "id",
    clientSecret: "secret",
    code: "code-1",
    redirectUri: "http://localhost:3999/oauth/callback",
    codeVerifier: "verifier-1",
  };

  function stubFetch(status: number, body: object) {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("posts the code with the PKCE verifier and returns the refresh token", async () => {
    const fetchMock = stubFetch(200, { access_token: "a", refresh_token: "refresh-1" });
    await expect(exchangeCode(oauthProvider("google"), exchange)).resolves.toBe("refresh-1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(Object.fromEntries(init.body)).toMatchObject({
      grant_type: "authorization_code",
      code: "code-1",
      code_verifier: "verifier-1",
      client_secret: "secret",
    });
  });

  it("reports the provider's error", async () => {
    stubFetch(400, { error: "invalid_grant", error_description: "Code expired" });
    await expect(exchangeCode(oauthProvider("google"), exchange)).rejects.toThrow(/Code expired/);
  });

  it("explains a missing refresh token", async () => {
    stubFetch(200, { access_token: "a" });
    await expect(exchangeCode(oauthProvider("microsoft"), exchange)).rejects.toThrow(
      /offline_access/,
    );
  });
});

describe("waitForCallback", () => {
  const port = 39871;

  it("ignores redirects without the right state, even errors, and returns the code", async () => {
    const code = waitForCallback({
      port,
      state: "right",
      onListening: async () => {
        const base = `http://127.0.0.1:${port}${CALLBACK_PATH}`;
        expect((await fetch(`${base}?state=wrong&code=forged`)).status).toBe(400);
        expect((await fetch(`${base}?error=access_denied`)).status).toBe(400);
        expect((await fetch(`http://127.0.0.1:${port}/other`)).status).toBe(404);
        await fetch(`${base}?state=right&code=real`);
      },
    });
    await expect(code).resolves.toBe("real");
  });

  it("fails with the provider's error description", async () => {
    const code = waitForCallback({
      port,
      state: "s",
      onListening: () =>
        void fetch(
          `http://127.0.0.1:${port}${CALLBACK_PATH}?state=s&error=access_denied&error_description=Denied`,
        ),
    });
    await expect(code).rejects.toThrow(/Denied/);
  });

  it("times out", async () => {
    await expect(waitForCallback({ port, state: "s", timeoutMs: 50 })).rejects.toThrow(/Timed out/);
  });
});
