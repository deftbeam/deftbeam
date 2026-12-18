"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { supportedLocale } from "@/i18n/locale";
import { createDemoAccount, signInDemoAccount } from "@/lib/auth/demo/demo";
import { requireOrg } from "@/lib/auth/organization";
import { getSession, requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { clientIp } from "@/lib/events/server";

import { nameFromEmail } from "./display-name";
import { inboxEmail } from "./inbox";
import { sandboxRefusal } from "./limits";
import { addSandboxAccount, createSandbox, sandboxCounts, sandboxOf, visitorKey } from "./sandbox";

export type StartDemoState = { status: "idle" } | { status: "error"; message: string };

/**
 * Starts a private sandbox for the visitor and signs them into it. The limits are checked without
 * a lock: two simultaneous clicks may both pass, which only matters at the margin of a limit that
 * exists to stop floods.
 */
export async function startDemo(): Promise<StartDemoState> {
  if (!env.DEMO_MODE) notFound();
  const now = new Date();
  // Someone already in a live sandbox goes back to it. The public pages are prerendered, so they
  // offer "Start" to everyone, and each click would otherwise make another sandbox.
  const session = await getSession();
  const current = session && (await sandboxOf(session.user.id));
  if (current && current.expiresAt > now) redirect("/dashboard");

  const visitor = visitorKey(clientIp(await headers()));
  const refusal = sandboxRefusal(await sandboxCounts(visitor, now));
  if (refusal) {
    const t = await getTranslations("demo.start");
    return { status: "error", message: t(refusal) };
  }

  const owner = await createSandbox({ visitor, locale: supportedLocale(await getLocale()), now });
  await signInDemoAccount(owner);
  redirect("/dashboard");
}

/** Where to go once the visitor is someone else: a full load, so no page keeps the old account. */
export type SwitchState =
  { status: "idle" } | { status: "error"; message: string } | { status: "switched"; href: string };

/**
 * Opens an invitation from the sandbox's inbox as the person it was sent to: signs the visitor in
 * as them (a sandbox account, created the first time), on the invitation's page. Only from the
 * sandbox's own inbox, and only while the invitation waits for an answer.
 */
export async function openInvitationAs(emailId: string): Promise<SwitchState> {
  if (!env.DEMO_MODE) notFound();
  const { user: visitor, organization } = await requireOrg();
  const sandbox = await sandboxOf(visitor.id);
  if (!sandbox || sandbox.organizationId !== organization.id) notFound();
  const t = await getTranslations("demo.inbox");

  const email = await inboxEmail(organization.id, emailId);
  const invited = email?.pendingInvitation;
  if (!invited) return { status: "error", message: t("notPending") };

  const [existing] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.email, invited.email));
  // Addresses are unique across accounts: one another sandbox already uses can't be opened here.
  if (existing && !sandbox.userIds.includes(existing.id)) {
    return { status: "error", message: t("addressTaken") };
  }
  const account =
    existing ??
    (await createDemoAccount({
      name: nameFromEmail(invited.email),
      email: invited.email,
      locale: supportedLocale(await getLocale()),
    }));
  if (!existing) await addSandboxAccount(organization.id, account.id);

  await signInDemoAccount(account);
  return { status: "switched", href: `/accept-invitation/${invited.id}` };
}

/**
 * Signs the visitor in as another account of their own sandbox (a teammate, an invitee, back to
 * the owner), to see the app with that person's role. Only accounts of the visitor's sandbox.
 */
export async function viewAs(userId: string): Promise<SwitchState> {
  if (!env.DEMO_MODE) notFound();
  const current = await requireUser();
  const sandbox = await sandboxOf(current.id);
  if (!sandbox?.userIds.includes(userId)) notFound();
  const [account] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(eq(user.id, userId));
  if (!account) notFound();

  await signInDemoAccount(account);
  return { status: "switched", href: "/dashboard" };
}
