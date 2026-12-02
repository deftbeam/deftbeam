import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { demoEmail, demoSandbox, invitation, user } from "@/lib/db/schema";
import { createLogger } from "@/lib/logger";

import type { RenderedEmail } from "./outbox";

const log = createLogger("email");

// The public demo's inbox (DEMO_MODE, src/features/demo): instead of sending, an email is kept for
// the sandbox it belongs to, which shows it at /inbox. That's an email to one of its accounts, to
// an address it invited, or one of its accounts asked for (a code sent to the new address when
// it changes its email). Any other email is dropped, so the demo never sends to anyone.

/** The sandbox whose account has this address. */
async function accountSandbox(address: string) {
  const [account] = await db
    .select({ organizationId: demoSandbox.organizationId })
    .from(user)
    .innerJoin(demoSandbox, sql`${user.id} = any(${demoSandbox.userIds})`)
    .where(eq(user.email, address))
    .limit(1);
  return account ? { organizationId: account.organizationId, invitationId: null } : null;
}

/** The sandbox an address belongs to, and the invitation when it's an invited address. */
async function sandboxFor(address: string) {
  const account = await accountSandbox(address);
  if (account) return account;

  // The newest pending invitation: the one whose email this is, sent a moment ago.
  const [invited] = await db
    .select({ organizationId: invitation.organizationId, invitationId: invitation.id })
    .from(invitation)
    .innerJoin(demoSandbox, eq(demoSandbox.organizationId, invitation.organizationId))
    .where(and(eq(invitation.email, address), eq(invitation.status, "pending")))
    .orderBy(desc(invitation.createdAt))
    .limit(1);
  return invited ?? null;
}

/**
 * Keeps a rendered email in its sandbox's inbox, or drops it when it belongs to none.
 * `requestedBy` (`EmailMessage.requestedBy`) is the account whose action sent it.
 */
export async function keepDemoEmail(email: RenderedEmail, requestedBy?: string): Promise<void> {
  const sandbox =
    (await sandboxFor(email.to.toLowerCase())) ??
    (requestedBy ? await accountSandbox(requestedBy.toLowerCase()) : null);
  if (!sandbox) {
    log.info("demo: not sending", { subject: email.subject, to: email.to });
    return;
  }
  await db.insert(demoEmail).values({
    organizationId: sandbox.organizationId,
    to: email.to,
    subject: email.subject,
    html: email.html,
    invitationId: sandbox.invitationId,
  });
}
