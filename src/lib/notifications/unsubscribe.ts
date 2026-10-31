import { createHmac, timingSafeEqual } from "node:crypto";

import { isNotificationType, type NotificationType } from "./types";

// Unsubscribe links work without signing in, so they carry who and what, signed with the app's
// secret. They don't expire: a link in an old email must still work (RFC 8058 and the Gmail and
// Yahoo sender rules expect that), and the most it can do is turn one type of email off.

function signature(secret: string, payload: string) {
  return createHmac("sha256", secret).update(`unsubscribe:${payload}`).digest("base64url");
}

export function createUnsubscribeToken(secret: string, userId: string, type: NotificationType) {
  const payload = Buffer.from(JSON.stringify({ u: userId, t: type })).toString("base64url");
  return `${payload}.${signature(secret, payload)}`;
}

/** The person and notification type a token names, or null when it's malformed or forged. */
export function readUnsubscribeToken(
  secret: string,
  token: unknown,
): { userId: string; type: NotificationType } | null {
  if (typeof token !== "string") return null;
  const [payload = "", given = "", extra] = token.split(".");
  if (!payload || !given || extra !== undefined) return null;

  const expected = Buffer.from(signature(secret, payload));
  const actual = Buffer.from(given);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const { u, t } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof u !== "string" || !u || !isNotificationType(t)) return null;
    return { userId: u, type: t };
  } catch {
    return null;
  }
}
