import { createHash, createHmac } from "node:crypto";

// What product analytics may send, and how a visitor is counted without anything stored in their
// browser (docs/analytics.md, "What's sent"). Plain TypeScript: unit-tested on its own.

/** Words in a property's name that suggest personal data; such values are never sent. */
const PERSONAL = new Set([
  "email",
  "name",
  "phone",
  "address",
  "ip",
  "token",
  "password",
  "secret",
]);

/** The words of a camelCase or snake_case name: `ownerEmail` is `owner`, `email`. */
function words(key: string) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
}

/** Values a property may have: plain text, numbers and yes/no, nothing nested. */
export type AnalyticsValue = string | number | boolean | null;

/**
 * Keeps only plain values whose names don't suggest personal data. PostHog's own `$` properties
 * pass, apart from `$ip`.
 */
export function cleanProperties(properties: Record<string, unknown>) {
  const clean: Record<string, AnalyticsValue> = {};
  for (const [key, value] of Object.entries(properties)) {
    const own = key.startsWith("$") && key !== "$ip";
    if (!own && words(key).some((word) => PERSONAL.has(word))) continue;
    if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
      clean[key] = value as AnalyticsValue;
    }
  }
  return clean;
}

/**
 * A page's path for a page view: no query string or fragment, which can hold tokens (a password
 * reset link) or search terms. Undefined for anything that isn't a path on this site.
 */
export function cleanPath(path: string): string | undefined {
  if (!path.startsWith("/") || path.startsWith("//")) return undefined;
  const bare = path.split(/[?#]/)[0]!;
  return bare.length <= 500 ? bare : undefined;
}

/** Only the host of a referrer from another site; nothing for links within this one. */
export function referringDomain(referrer: string | undefined, appUrl: string) {
  if (!referrer) return undefined;
  try {
    const { host } = new URL(referrer);
    return host && host !== new URL(appUrl).host ? host : undefined;
  } catch {
    return undefined;
  }
}

/**
 * An ID for a signed-out visitor that changes every day (UTC) and can't be traced back: a hash of
 * their address and browser with a secret daily salt, so the same visitor counts once a day and
 * nothing is stored on their device. The salt comes from the app's secret, so it can't be
 * recomputed outside the server.
 */
export function anonymousId(
  { ip, userAgent }: { ip: string | null; userAgent: string | null },
  secret: string,
  now = new Date(),
) {
  const day = now.toISOString().slice(0, 10);
  const salt = createHmac("sha256", secret).update(`analytics:${day}`).digest();
  const hash = createHash("sha256")
    .update(salt)
    .update(`${ip ?? ""}\n${userAgent ?? ""}`)
    .digest("base64url");
  return `anon_${hash.slice(0, 32)}`;
}

/** Whether the browser asks not to be tracked: Do Not Track or Global Privacy Control. */
export function declinesTracking(headers: Headers) {
  return headers.get("dnt") === "1" || headers.get("sec-gpc") === "1";
}
