import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";

import { env } from "@/lib/env";

import { authCookiePrefix } from "./internal/cookie-prefix";

/**
 * True when the request carries a session cookie. This only checks that the cookie EXISTS, not
 * that the session is valid, so it is good for optimistic redirects in src/proxy.ts and nothing
 * else. Pages and actions must still call `requireUser()`.
 */
export function hasSessionCookie(request: NextRequest): boolean {
  return (
    getSessionCookie(request, { cookiePrefix: authCookiePrefix(env.NEXT_PUBLIC_APP_URL) }) !== null
  );
}
