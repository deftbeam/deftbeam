import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { invitation, member, user } from "@/lib/db/schema";

import { openInvitations } from "./invitations";

// The members page's lists. `organizationId` always comes from requireOrg().

/** Everyone in the organization, in the order they joined. */
export async function listMembers(organizationId: string) {
  return db
    .select({
      id: member.id,
      userId: member.userId,
      role: member.role,
      user: { name: user.name, email: user.email, image: user.image },
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt), asc(member.id));
}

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
