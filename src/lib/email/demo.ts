import "server-only";

import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { demoEmail, demoSandbox, user } from "@/lib/db/schema";
import { createLogger } from "@/lib/logger";

import type { RenderedEmail } from "./outbox";

const log = createLogger("email");

// The public demo's inbox (DEMO_MODE, src/features/demo): instead of sending, an email is kept for
// the sandbox it belongs to, which shows it at /inbox. That's the sandbox of the account whose
// action sent it (an invitation, a code sent to a new address), or else of the account it's
// addressed to. Any other email is dropped, so the demo never sends to anyone.
//
// Never by the recipient's address alone when someone sent it: every sandbox invites made-up
// addresses on the same domain, so one sandbox's invitation to an address another sandbox already
// uses would land in that other sandbox's inbox, with a link that lets it in.

/** The sandbox whose account has this address. */
async function accountSandbox(address: string) {
  const [account] = await db
    .select({ organizationId: demoSandbox.organizationId })
    .from(user)
    .innerJoin(demoSandbox, sql`${user.id} = any(${demoSandbox.userIds})`)
    .where(eq(user.email, address.toLowerCase()))
    .limit(1);
  return account?.organizationId ?? null;
}

/**
 * Keeps a rendered email in its sandbox's inbox, or drops it when it belongs to none.
 * `requestedBy` and `invitationId` are `EmailMessage`'s: the account whose action sent it, and the
 * invitation an invitation email carries.
 */
export async function keepDemoEmail(
  email: RenderedEmail,
  { requestedBy, invitationId }: { requestedBy?: string; invitationId?: string } = {},
): Promise<void> {
  const organizationId = await accountSandbox(requestedBy ?? email.to);
  if (!organizationId) {
    log.info("demo: not sending", { subject: email.subject, to: email.to });
    return;
  }
  await db.insert(demoEmail).values({
    organizationId,
    to: email.to,
    subject: email.subject,
    html: email.html,
    invitationId: invitationId ?? null,
  });
}
