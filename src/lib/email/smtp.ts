import type { SMTPTransportOptions } from "nodemailer";
import wellKnown from "nodemailer/lib/well-known";

import type { Env } from "@/lib/env-schema";

export type SmtpEnv = Pick<
  Env,
  | "SMTP_SERVICE"
  | "SMTP_HOST"
  | "SMTP_PORT"
  | "SMTP_SECURITY"
  | "SMTP_AUTH"
  | "SMTP_USER"
  | "SMTP_PASSWORD"
  | "SMTP_OAUTH_CLIENT_ID"
  | "SMTP_OAUTH_CLIENT_SECRET"
  | "SMTP_OAUTH_REFRESH_TOKEN"
  | "SMTP_OAUTH_TOKEN_URL"
  | "SMTP_OAUTH_SCOPE"
>;

type SmtpService = { host: string; port: number; authMethod?: string };

/**
 * The server settings of a provider in Nodemailer's list (QQ, Gmail, Outlook365, Hotmail and
 * about 90 more), looked up by name, alias or email domain, case-insensitively. Undefined for
 * unknown names and for entries that aren't a real server (like Maildev, a local test tool).
 */
export function smtpService(name: string): SmtpService | undefined {
  const service = wellKnown(name);
  if (!service || !service.host || !service.port) return undefined;
  return { host: service.host, port: Number(service.port), authMethod: service.authMethod };
}

/**
 * Nodemailer options for EMAIL_TRANSPORT=smtp. Every provider (QQ Mail, Gmail, Outlook or any
 * other SMTP server) is configured through environment variables alone: SMTP_SERVICE fills in a
 * known provider's server, and SMTP_HOST / SMTP_PORT / SMTP_SECURITY override it. docs/email.md
 * lists the values for each provider.
 */
export function smtpOptions(env: SmtpEnv): SMTPTransportOptions {
  const service = env.SMTP_SERVICE ? smtpService(env.SMTP_SERVICE) : undefined;
  if (env.SMTP_SERVICE && !service) {
    // The env schema rejects unknown names; this only guards callers that skip validation.
    throw new Error(`Unknown SMTP_SERVICE "${env.SMTP_SERVICE}"; see docs/email.md`);
  }
  const port = env.SMTP_PORT ?? service?.port ?? 587;
  // Port 465 speaks TLS from the first byte; 587 and 25 start in plain text and upgrade with
  // STARTTLS. That's how every major provider documents its ports, so the port decides unless
  // SMTP_SECURITY says otherwise.
  const security = env.SMTP_SECURITY ?? (port === 465 ? "tls" : "starttls");
  return {
    host: env.SMTP_HOST ?? service?.host,
    port,
    secure: security === "tls",
    // Refuse a server that doesn't offer STARTTLS instead of sending credentials and emails in
    // plain text.
    requireTLS: security === "starttls",
    // A few providers only accept one login method (LOGIN rather than PLAIN, for example).
    ...(service?.authMethod && { authMethod: service.authMethod }),
    auth: smtpAuth(env),
  };
}

function smtpAuth(env: SmtpEnv): SMTPTransportOptions["auth"] {
  switch (env.SMTP_AUTH ?? "password") {
    case "password":
      return { user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
    case "oauth2":
      return {
        type: "OAuth2",
        user: env.SMTP_USER,
        clientId: env.SMTP_OAUTH_CLIENT_ID,
        clientSecret: env.SMTP_OAUTH_CLIENT_SECRET,
        refreshToken: env.SMTP_OAUTH_REFRESH_TOKEN,
        // Nodemailer defaults to Google's token endpoint; Microsoft needs its own endpoint and
        // the SMTP scope in the token request.
        accessUrl: env.SMTP_OAUTH_TOKEN_URL,
        customParams: env.SMTP_OAUTH_SCOPE ? { scope: env.SMTP_OAUTH_SCOPE } : undefined,
      };
    case "none":
      return undefined;
  }
}
