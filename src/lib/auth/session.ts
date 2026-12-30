import "server-only";

import { APIError } from "better-auth/api";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { localeOf } from "@/i18n/locale";
import { getTranslator } from "@/i18n/translator";
import { PasswordAddedEmail } from "@/lib/email/templates/auth-emails";
import { env } from "@/lib/env";

import { safeCallbackUrl, SESSION_ENDED_PATH } from "./callback-url";
import { appUrl, queueEmail } from "./extension";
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

/** How recent a sign-in must be to add a first password. */
const RECENT_SIGN_IN_MS = 15 * 60 * 1000;

const isRecent = (signedInAt: Date | string, now: Date) =>
  now.getTime() - new Date(signedInAt).getTime() <= RECENT_SIGN_IN_MS;

/** Whether the person signed in recently enough to add a first password. */
export async function signedInRecently(now?: Date): Promise<boolean> {
  const session = await getSession();
  // The time is read after the session: a page that reads it first can't be prerendered.
  return session !== null && isRecent(session.session.createdAt, now ?? new Date());
}

/**
 * Gives the signed-in account its first password, for someone who signed up with a magic link or
 * a sign-in provider and so has none, and tells them by email. Only from a recent sign-in: a
 * password outlives the session and makes new ones, so a browser left signed in mustn't be enough
 * to add one. Changing an existing password is Better Auth's changePassword, which asks for the
 * current one.
 */
export async function setFirstPassword(
  newPassword: string,
  now = new Date(),
): Promise<"set" | "signInAgain" | "alreadySet"> {
  const session = await getSession();
  if (!session) redirect(SESSION_ENDED_PATH);
  if (!isRecent(session.session.createdAt, now)) return "signInAgain";
  try {
    await auth.api.setPassword({ body: { newPassword }, headers: await headers() });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "PASSWORD_ALREADY_SET")
      return "alreadySet";
    throw error;
  }
  const locale = localeOf(session.user);
  const t = await getTranslator(locale);
  queueEmail({
    to: session.user.email,
    subject: t("emails.passwordAdded.subject"),
    // Choosing another password there also signs out everyone who used this one.
    react: PasswordAddedEmail({ url: appUrl("/forgot-password", locale), t, locale }),
  });
  return "set";
}
