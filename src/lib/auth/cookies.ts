import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";

/**
 * True when the request carries a session cookie. This only checks that the cookie EXISTS, not
 * that the session is valid, so it is good for optimistic redirects in src/proxy.ts and nothing
 * else. Pages and actions must still call `requireUser()`.
 */
export function hasSessionCookie(request: NextRequest): boolean {
  return getSessionCookie(request) !== null;
}
