import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { member, organization, organizationDeletion } from "@/lib/db/schema";

/** When the organization is due to be deleted, or null if it isn't. */
export async function scheduledDeletion(organizationId: string): Promise<Date | null> {
  const [row] = await db
    .select({ deleteAfter: organizationDeletion.deleteAfter })
    .from(organizationDeletion)
    .where(eq(organizationDeletion.organizationId, organizationId))
    .limit(1);
  return row?.deleteAfter ?? null;
}

/**
 * The scheduled deletion of an organization `userId` belongs to, with its name and their role, or
 * null. Never redirects, unlike requireOrg(): the banner it's for also shows on pages for people
 * without an organization.
 */
export async function deletionNotice(userId: string, organizationId: string) {
  const [row] = await db
    .select({
      deleteAfter: organizationDeletion.deleteAfter,
      name: organization.name,
      role: member.role,
    })
    .from(organizationDeletion)
    .innerJoin(organization, eq(organization.id, organizationDeletion.organizationId))
    .innerJoin(member, and(eq(member.organizationId, organization.id), eq(member.userId, userId)))
    .where(eq(organizationDeletion.organizationId, organizationId))
    .limit(1);
  return row ?? null;
}
