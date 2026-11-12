import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { ownSessionConditions } from "@/lib/auth/extensions";
import type { AccountExporter } from "@/lib/data-export/types";
import { db } from "@/lib/db";
import { account, member, organization, session, user } from "@/lib/db/schema";

import { membershipRows, profileRows, sessionRows, signInMethodRows } from "./export-rows";

// The account's own sections of a person's export (listed in `accountExporters`), each reading
// only that person's rows.

export const accountExports: AccountExporter[] = [
  {
    name: "profile",
    async rows(userId) {
      const [row] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
      return row ? profileRows(row) : [];
    },
  },
  {
    name: "signInMethods",
    async rows(userId) {
      return signInMethodRows(
        await db
          .select({ providerId: account.providerId, createdAt: account.createdAt })
          .from(account)
          .where(eq(account.userId, userId))
          .orderBy(asc(account.createdAt)),
      );
    },
  },
  {
    name: "sessions",
    async rows(userId) {
      return sessionRows(
        await db
          .select({
            userAgent: session.userAgent,
            ipAddress: session.ipAddress,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            expiresAt: session.expiresAt,
          })
          .from(session)
          // Only the person's own: a module can mark sessions that are someone else's.
          .where(and(eq(session.userId, userId), ...ownSessionConditions))
          .orderBy(asc(session.createdAt)),
      );
    },
  },
  {
    name: "memberships",
    async rows(userId) {
      return membershipRows(
        await db
          .select({
            organization: organization.name,
            role: member.role,
            createdAt: member.createdAt,
          })
          .from(member)
          .innerJoin(organization, eq(member.organizationId, organization.id))
          .where(eq(member.userId, userId))
          .orderBy(asc(member.createdAt)),
      );
    },
  },
];
