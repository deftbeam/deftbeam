import "server-only";

import { APIError } from "better-auth/api";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { env } from "@/lib/env";

import { safeCallbackUrl, SESSION_ENDED_PATH } from "./callback-url";
import { authCookiePrefix } from "./internal/cookie-prefix";
import { auth } from "./server";

// The Data Access Layer for sessions: every server-side session check goes through here.
// `cache` makes repeated calls within one request hit the database once.
export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId) return session;
  // An organization the session may not open isn't its active one, for everything that reads it.
  // Loaded when called: the extensions import modules that import this file and ./server.
  const { authExtensions } = await import("./extensions");
  for (const extension of authExtensions) {
    if ((await extension.mayOpenOrganization?.(session, organizationId)) === false) {
      return { ...session, session: { ...session.session, activeOrganizationId: null } };
    }
  }
  return session;
});

/**
 * On the sign-in and sign-up pages: someone already signed in goes where they were headed
 * instead of to a form for an account they have. A safety net (inside Suspense, the redirect
 * arrives late): src/proxy.ts already sends visitors with a session cookie on before the page.
 */
export async function sendSignedInVisitorOn(callbackUrl: string | string[] | undefined) {
  if (await getSession()) {
    redirect(safeCallbackUrl(typeof callbackUrl === "string" ? callbackUrl : undefined));
  }
}

/** Returns the signed-in user, or redirects to sign-in. Use in pages, layouts and actions. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect(SESSION_ENDED_PATH);
  return session.user;
}

/**
 * True when the request carries a session cookie, without checking it against the database.
 * Good enough to pick "Dashboard" over "Sign in" on a public demo's pages; never use it to grant
 * access. It's request data: a page that calls it renders on every request instead of being
 * prerendered, which is why the public pages outside the demo don't (src/proxy.ts).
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

/** How recent a sign-in must be to add a first password: Better Auth's own default "fresh" age. */
export const FRESH_SIGN_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Gives the signed-in account its first password, for someone who signed up with a magic link or
 * a sign-in provider and so has none. Only from a recent sign-in: a password outlives the session,
 * so a session cookie copied days ago mustn't be enough to add one. Changing an existing password
 * is Better Auth's changePassword, which asks for the current one.
 */
export async function setFirstPassword(
  newPassword: string,
  now = new Date(),
): Promise<"set" | "signInAgain" | "alreadySet"> {
  const session = await getSession();
  if (!session) redirect(SESSION_ENDED_PATH);
  if (now.getTime() - new Date(session.session.createdAt).getTime() > FRESH_SIGN_IN_MS) {
    return "signInAgain";
  }
  try {
    await auth.api.setPassword({ body: { newPassword }, headers: await headers() });
    return "set";
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "PASSWORD_ALREADY_SET")
      return "alreadySet";
    throw error;
  }
}
