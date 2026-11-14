import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { hasPermission } from "@/lib/auth/permissions";
import type { OrganizationExporter } from "@/lib/data-export/types";
import { db } from "@/lib/db";
import { invitation, member, organization, user } from "@/lib/db/schema";

import { invitationRows, memberRows, organizationRows } from "./export-rows";

// The organization's own sections of its export (listed in `organizationExporters`), each
// reading only that organization's rows.

export const organizationExports: OrganizationExporter[] = [
  {
    name: "organization",
    async rows(organizationId) {
      const [row] = await db
        .select()
        .from(organization)
        .where(eq(organization.id, organizationId))
        .limit(1);
      return row ? organizationRows(row) : [];
    },
  },
  {
    name: "members",
    async rows(organizationId) {
      return memberRows(
        await db
          .select({
            name: user.name,
            email: user.email,
            role: member.role,
            createdAt: member.createdAt,
          })
          .from(member)
          .innerJoin(user, eq(member.userId, user.id))
          .where(eq(member.organizationId, organizationId))
          .orderBy(asc(member.createdAt)),
      );
    },
  },
  {
    name: "invitations",
    async rows(organizationId) {
      return invitationRows(
        await db
          .select({
            email: invitation.email,
            role: invitation.role,
            createdAt: invitation.createdAt,
            expiresAt: invitation.expiresAt,
          })
          .from(invitation)
          .where(
            and(eq(invitation.organizationId, organizationId), eq(invitation.status, "pending")),
          )
          .orderBy(asc(invitation.createdAt)),
      );
    },
  },
];

/**
 * The organization, when this person is one of its owners: only owners may export it, the same
 * as deleting it. Null otherwise, including when they've left it.
 */
export async function organizationOwnedBy(organizationId: string, userId: string) {
  const [row] = await db
    .select({ id: organization.id, name: organization.name, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return row && hasPermission(row.role, { data: ["export"] })
    ? { id: row.id, name: row.name }
    : null;
}
