import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { demoEmail, invitation } from "@/lib/db/schema";

// A sandbox's inbox: the emails the demo kept instead of sending (src/lib/email/demo.ts). Every
// query is scoped to the organization from requireOrg().

/** The newest emails first, without their bodies. */
export function listInbox(organizationId: string) {
  return db
    .select({
      id: demoEmail.id,
      to: demoEmail.to,
      subject: demoEmail.subject,
      createdAt: demoEmail.createdAt,
    })
    .from(demoEmail)
    .where(eq(demoEmail.organizationId, organizationId))
    .orderBy(desc(demoEmail.createdAt))
    .limit(50);
}

/** One email with its body and, for an invitation, the invitation still waiting for an answer. */
export async function inboxEmail(organizationId: string, id: string) {
  const [email] = await db
    .select({
      id: demoEmail.id,
      to: demoEmail.to,
      subject: demoEmail.subject,
      html: demoEmail.html,
      createdAt: demoEmail.createdAt,
      invitationId: invitation.id,
      invitationEmail: invitation.email,
      invitationStatus: invitation.status,
    })
    .from(demoEmail)
    .leftJoin(
      invitation,
      and(eq(invitation.id, demoEmail.invitationId), eq(invitation.organizationId, organizationId)),
    )
    .where(and(eq(demoEmail.id, id), eq(demoEmail.organizationId, organizationId)));
  if (!email) return null;
  const { invitationId, invitationEmail, invitationStatus, ...rest } = email;
  return {
    ...rest,
    pendingInvitation:
      invitationId && invitationEmail && invitationStatus === "pending"
        ? { id: invitationId, email: invitationEmail }
        : null,
  };
}
