import createMiddleware from "next-intl/middleware";
import { hasLocale } from "next-intl";
import { NextResponse, type NextRequest } from "next/server";

import { routing } from "@/i18n/routing";
import { signedInDestination } from "@/lib/auth/callback-url";
import { hasSessionCookie } from "@/lib/auth/cookies";
import { env } from "@/lib/env";
import { SIGNED_IN_ROUTES } from "@/lib/routes";
import { buildCsp } from "@/lib/security/csp";
import { cspSources } from "@/lib/security/csp-sources";

// Built once from the running app's settings (a Docker image gets them only when it starts, so
// the build can't), and set on every page below.
let csp: string | undefined;

function withCsp(response: NextResponse) {
  csp ??= buildCsp(env, cspSources);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

// Two jobs, both redirects or rewrites, never the security boundary, plus the pages' Content
// Security Policy (docs/security.md):
// 1. Languages (next-intl): English pages keep their address, other languages get a prefix
//    (/zh/pricing); a first visit follows the browser's language and a cookie remembers the
//    choice, so plain paths in redirects land in the visitor's language.
// 2. Sends visitors without a session cookie from signed-in sections (SIGNED_IN_ROUTES in
//    src/lib/routes.ts) to sign-in, remembering where they were going. Pages and actions still
//    verify the session on the server.
// 3. Sends visitors with one from the sign-in and sign-up forms into the app. Public pages show
//    everyone the same "Sign in" and "Get started" links, so they stay prerendered instead of
//    reading the cookie on every request; this is where a signed-in visitor's click turns into
//    the dashboard. A public demo's forms offer a sandbox instead, so it keeps them.
const handleLanguage = createMiddleware(routing);

const SIGNED_OUT_FORMS = ["sign-in", "sign-up"];

/**
 * The default language has no prefix, so next-intl sends `/en/pricing` to `/pricing`, with a
 * temporary redirect. Made permanent (308, its headers and language cookie kept), it tells
 * search engines the prefixed address is never the page's. Switching language in the app sets
 * the cookie in the browser first, so a browser that remembers the redirect still lands right.
 */
function permanentPrefixRedirect(response: NextResponse, prefix: string | null) {
  if (prefix !== routing.defaultLocale || response.status !== 307) return response;
  return new NextResponse(null, { status: 308, headers: response.headers });
}

export function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const [, first = "", second = ""] = pathname.split("/");
  const prefix = hasLocale(routing.locales, first) ? first : null;
  const section = prefix ? second : first;

  if (!env.DEMO_MODE && SIGNED_OUT_FORMS.includes(section) && hasSessionCookie(request)) {
    const destination = signedInDestination(searchParams);
    if (destination) {
      return withCsp(
        NextResponse.redirect(new URL(`${prefix ? `/${prefix}` : ""}${destination}`, request.url)),
      );
    }
  }

  if (SIGNED_IN_ROUTES.includes(section) && !hasSessionCookie(request)) {
    const signIn = new URL(`${prefix ? `/${prefix}` : ""}/sign-in`, request.url);
    // Without the prefix: the sign-in form navigates within the current language.
    const target = prefix ? pathname.slice(prefix.length + 1) || "/" : pathname;
    signIn.searchParams.set("callbackUrl", target + search);
    return withCsp(NextResponse.redirect(signIn));
  }
  return withCsp(permanentPrefixRedirect(handleLanguage(request), prefix));
}

export const config = {
  // Every page; not API routes, Next.js internals, the share image or files like robots.txt.
  matcher: ["/((?!api|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
