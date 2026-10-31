import createMiddleware from "next-intl/middleware";
import { hasLocale } from "next-intl";
import { NextResponse, type NextRequest } from "next/server";

import { routing } from "@/i18n/routing";
import { hasSessionCookie } from "@/lib/auth/cookies";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

// Two jobs, both redirects or rewrites, never the security boundary:
// 1. Languages (next-intl): English pages keep their address, other languages get a prefix
//    (/zh/pricing); a first visit follows the browser's language and a cookie remembers the
//    choice, so plain paths in redirects land in the visitor's language.
// 2. Sends visitors without a session cookie from signed-in sections (SIGNED_IN_ROUTES in
//    src/lib/routes.ts) to sign-in, remembering where they were going. Pages and actions still
//    verify the session on the server.
const handleLanguage = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, first = "", second = ""] = pathname.split("/");
  const prefix = hasLocale(routing.locales, first) ? first : null;
  const section = prefix ? second : first;

  if (SIGNED_IN_ROUTES.includes(section) && !hasSessionCookie(request)) {
    const signIn = new URL(`${prefix ? `/${prefix}` : ""}/sign-in`, request.url);
    // Without the prefix: the sign-in form navigates within the current language.
    const target = prefix ? pathname.slice(prefix.length + 1) || "/" : pathname;
    signIn.searchParams.set("callbackUrl", target + search);
    return NextResponse.redirect(signIn);
  }
  return handleLanguage(request);
}

export const config = {
  // Every page; not API routes, Next.js internals, the share image or files like robots.txt.
  matcher: ["/((?!api|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
