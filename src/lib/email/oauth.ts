import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

// The one-time OAuth2 authorization behind `pnpm email:oauth`: the mailbox owner signs in once in
// the browser, and the refresh token that comes back lets Nodemailer get fresh access tokens for
// SMTP from then on (SMTP_AUTH=oauth2).

export type OAuthProvider = {
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  /** Provider-specific authorize parameters, such as Google's request for a refresh token. */
  authorizeParams: Record<string, string>;
  /** Settings to print next to the refresh token, besides the shared SMTP_AUTH=oauth2. */
  env: Record<string, string>;
};

export const CALLBACK_PATH = "/oauth/callback";

export function oauthProvider(name: string, tenant = "common"): OAuthProvider {
  if (name === "google") {
    return {
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      scope: "https://mail.google.com/",
      // Without both, Google returns no refresh token when the account has authorized before.
      authorizeParams: { access_type: "offline", prompt: "consent" },
      env: { SMTP_SERVICE: "gmail" },
    };
  }
  if (name === "microsoft") {
    if (!/^[A-Za-z0-9.-]+$/.test(tenant)) {
      throw new Error(`"${tenant}" is not a tenant ID, domain, "common" or "consumers"`);
    }
    const base = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0`;
    const scope = "https://outlook.office.com/SMTP.Send offline_access";
    return {
      authorizeUrl: `${base}/authorize`,
      tokenUrl: `${base}/token`,
      scope,
      authorizeParams: { response_mode: "query", prompt: "select_account" },
      env: {
        SMTP_SERVICE: tenant === "consumers" ? "hotmail" : "outlook365",
        SMTP_OAUTH_TOKEN_URL: `${base}/token`,
        SMTP_OAUTH_SCOPE: scope,
      },
    };
  }
  throw new Error(`Unknown provider "${name}"; use google or microsoft`);
}

/** PKCE (RFC 7636): the token request must prove it comes from whoever started the sign-in. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export function authorizationUrl(
  provider: OAuthProvider,
  options: {
    clientId: string;
    redirectUri: string;
    state: string;
    codeChallenge: string;
    loginHint?: string;
  },
): string {
  const url = new URL(provider.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    response_type: "code",
    scope: provider.scope,
    state: options.state,
    code_challenge: options.codeChallenge,
    code_challenge_method: "S256",
    ...(options.loginHint && { login_hint: options.loginHint }),
    ...provider.authorizeParams,
  }).toString();
  return url.toString();
}

export async function exchangeCode(
  provider: OAuthProvider,
  options: {
    clientId: string;
    clientSecret: string;
    code: string;
    redirectUri: string;
    codeVerifier: string;
  },
): Promise<string> {
  const response = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code: options.code,
      redirect_uri: options.redirectUri,
      code_verifier: options.codeVerifier,
      scope: provider.scope,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok) {
    const detail = body.error_description ?? body.error ?? `HTTP ${response.status}`;
    throw new Error(`The token request was refused: ${detail}`);
  }
  if (!body.refresh_token) {
    throw new Error(
      "Signed in, but no refresh token came back. For Microsoft, check that the app has the " +
        "offline_access permission; for Google, remove the app's access in your Google Account " +
        "and run this again.",
    );
  }
  return body.refresh_token;
}

/**
 * Listens on the loopback addresses (IPv4 and, where available, IPv6, since browsers may resolve
 * "localhost" to either) until the provider redirects back with an authorization code.
 */
export async function waitForCallback(options: {
  port: number;
  state: string;
  timeoutMs?: number;
  /** Called once the server listens, so the browser is never sent to a port that isn't open. */
  onListening?: () => void;
}): Promise<string> {
  const servers: Server[] = [];
  const result = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Timed out waiting for the sign-in to finish.")),
      options.timeoutMs ?? 5 * 60_000,
    );
    const handler = (request: IncomingMessage, response: ServerResponse) => {
      // One request per connection: nothing lingers to hold the port once the sign-in is done.
      response.setHeader("connection", "close");
      const url = new URL(request.url ?? "/", "http://localhost");
      if (url.pathname !== CALLBACK_PATH) {
        response.writeHead(404).end();
        return;
      }
      // Settle only once the page has reached the browser, since settling closes the server.
      const page = (message: string, settle: () => void) => {
        clearTimeout(timer);
        response.on("finish", settle);
        response
          .writeHead(200, { "content-type": "text/plain; charset=utf-8" })
          .end(`${message}\n`);
      };
      // A different state means the redirect didn't come from the sign-in this run started
      // (providers send the state back on errors too), so it can neither finish nor cancel it.
      if (url.searchParams.get("state") !== options.state) {
        response.writeHead(400).end("Unexpected request.\n");
        return;
      }
      const error = url.searchParams.get("error");
      if (error) {
        const description = url.searchParams.get("error_description") ?? error;
        page("Sign-in failed. Return to the terminal for details.", () =>
          reject(new Error(`Sign-in failed: ${description}`)),
        );
        return;
      }
      const code = url.searchParams.get("code");
      if (!code) {
        response.writeHead(400).end("Unexpected request.\n");
        return;
      }
      page("Signed in. You can close this tab and return to the terminal.", () => resolve(code));
    };
    for (const host of ["127.0.0.1", "::1"]) {
      const server = createServer(handler);
      server.on("error", (error: NodeJS.ErrnoException) => {
        // A machine without IPv6 can't bind ::1; IPv4 alone is enough there.
        if (host === "::1" && ["EADDRNOTAVAIL", "EAFNOSUPPORT"].includes(error.code ?? "")) return;
        clearTimeout(timer);
        reject(
          error.code === "EADDRINUSE"
            ? new Error(`Port ${options.port} is in use; pass another with --port.`)
            : error,
        );
      });
      server.listen(options.port, host, host === "127.0.0.1" ? options.onListening : undefined);
      servers.push(server);
    }
  });
  try {
    return await result;
  } finally {
    await Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((done) => {
            // A server that never started reports an error here; it's closed either way.
            server.close(() => done());
            // An idle connection the browser opened in advance would keep close() waiting.
            server.closeAllConnections();
          }),
      ),
    );
  }
}

/** Runs the whole authorization and returns the refresh token. */
export async function authorizeMailbox(options: {
  provider: OAuthProvider;
  clientId: string;
  clientSecret: string;
  port: number;
  loginHint?: string;
  /** Shows the sign-in URL to the user: prints it, and opens a browser where possible. */
  openBrowser: (url: string) => void;
}): Promise<string> {
  const redirectUri = `http://localhost:${options.port}${CALLBACK_PATH}`;
  const state = randomBytes(16).toString("base64url");
  const { verifier, challenge } = pkcePair();
  const url = authorizationUrl(options.provider, {
    clientId: options.clientId,
    redirectUri,
    state,
    codeChallenge: challenge,
    loginHint: options.loginHint,
  });
  const code = await waitForCallback({
    port: options.port,
    state,
    onListening: () => options.openBrowser(url),
  });
  return exchangeCode(options.provider, {
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    code,
    redirectUri,
    codeVerifier: verifier,
  });
}
