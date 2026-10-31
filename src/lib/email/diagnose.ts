type SmtpFailure = { code?: string; responseCode?: number; message?: string };

const CONNECTION_HINT =
  "Couldn't connect to the SMTP server. Check SMTP_HOST and SMTP_PORT. Many networks and cloud " +
  "hosts block outgoing SMTP ports (25, 465, 587); try the provider's other port.";

/**
 * A plain-language next step for a failed send, for `pnpm email:test`. Reads the SMTP error that
 * deliverEmail() attaches as `cause`; undefined when there's nothing more specific to say than
 * the error itself.
 */
export function explainEmailError(error: unknown): string | undefined {
  const failure = (error instanceof Error ? error.cause : undefined) as SmtpFailure | undefined;
  if (!failure || typeof failure !== "object") return undefined;
  const message = failure.message ?? "";

  if (/certificate|self[- ]signed|CERT_/i.test(message)) {
    return (
      "The server's TLS certificate couldn't be verified. Check that SMTP_HOST is the provider's " +
      "official server name, not an IP address or an alias that the certificate doesn't cover."
    );
  }
  if (/ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ECONNRESET/.test(message)) {
    return CONNECTION_HINT;
  }
  switch (failure.code) {
    case "EAUTH":
      return (
        "The server rejected the login. QQ Mail needs the authorization code from its settings, " +
        "not your QQ password. Gmail needs an app password (with 2-Step Verification on) or " +
        "SMTP_AUTH=oauth2. Outlook and Microsoft 365 are retiring password logins: use " +
        "SMTP_AUTH=oauth2. Also check that SMTP_USER is the full email address."
      );
    case "EOAUTH2":
      return (
        "Getting an OAuth2 access token failed. Check SMTP_OAUTH_CLIENT_ID, " +
        "SMTP_OAUTH_CLIENT_SECRET and SMTP_OAUTH_REFRESH_TOKEN; for Microsoft, also " +
        "SMTP_OAUTH_TOKEN_URL and SMTP_OAUTH_SCOPE. Refresh tokens expire when revoked or unused."
      );
    case "EDNS":
      return "SMTP_HOST couldn't be found. Check it for typos, or use SMTP_SERVICE instead.";
    case "ECONNECTION":
    case "ETIMEDOUT":
      return CONNECTION_HINT;
    case "EREQUIRETLS":
    case "ETLS":
      return (
        "The encrypted connection failed. Use SMTP_SECURITY=tls on port 465 and starttls on " +
        "587; a server that offers no encryption isn't supported."
      );
    case "EENVELOPE":
      return (
        "The server refused the sender or the recipient. Most providers only send from the " +
        "mailbox you sign in with: set EMAIL_FROM to the SMTP_USER address."
      );
  }
  if (failure.responseCode && failure.responseCode >= 500) {
    return (
      `The server refused the message (SMTP ${failure.responseCode}). If it mentions the sender, ` +
      "set EMAIL_FROM to the SMTP_USER address."
    );
  }
  return undefined;
}
