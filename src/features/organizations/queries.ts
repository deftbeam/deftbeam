import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { invitation } from "@/lib/db/schema";

import { openInvitations } from "./invitations";

// The members page's invitations (its members are in `members.ts`). `organizationId` always comes
// from requireOrg().

/** Invitations that can still be accepted, oldest first. */
export async function listOpenInvitations(organizationId: string) {
  const pending = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
    })
    .from(invitation)
    .where(and(eq(invitation.organizationId, organizationId), eq(invitation.status, "pending")))
    .orderBy(asc(invitation.createdAt), asc(invitation.id));
  return openInvitations(pending);
}
