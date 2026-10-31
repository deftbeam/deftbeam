import "server-only";

import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "./server";

// The Data Access Layer for sessions: every server-side session check goes through here.
// `cache` makes repeated calls within one request hit the database once.
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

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
  return getSessionCookie(await headers()) !== null;
}

/** Whether the signed-in user has a password (vs. only magic links or sign-in providers). */
export async function hasPassword(): Promise<boolean> {
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  return accounts.some((account) => account.providerId === "credential");
}
