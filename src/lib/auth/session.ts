import "server-only";

import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { env } from "@/lib/env";

import { safeCallbackUrl } from "./callback-url";
import { authCookiePrefix } from "./cookie-prefix";
import { auth } from "./server";

// The Data Access Layer for sessions: every server-side session check goes through here.
// `cache` makes repeated calls within one request hit the database once.
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/**
 * On the sign-in and sign-up pages: someone already signed in goes where they were headed
 * instead of to a form for an account they have. A safety net (inside Suspense, the redirect
 * arrives late): links on public pages already point signed-in visitors into the app.
 */
export async function sendSignedInVisitorOn(callbackUrl: string | string[] | undefined) {
  if (await getSession()) {
    redirect(safeCallbackUrl(typeof callbackUrl === "string" ? callbackUrl : undefined));
  }
}

/** Returns the signed-in user, or redirects to sign-in. Use in pages, layouts and actions. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

/**
 * True when the request carries a session cookie, without checking it against the database.
 * Good enough to pick "Dashboard" over "Sign in" on public pages; never use it to grant access.
 */
export async function mightBeSignedIn(): Promise<boolean> {
  const cookiePrefix = authCookiePrefix(env.NEXT_PUBLIC_APP_URL);
  return getSessionCookie(await headers(), { cookiePrefix }) !== null;
}

/** Whether the signed-in user has a password (vs. only magic links or sign-in providers). */
export async function hasPassword(): Promise<boolean> {
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  return accounts.some((account) => account.providerId === "credential");
}
