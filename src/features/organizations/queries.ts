import "server-only";

import { and, asc, count, eq, gt, ilike } from "drizzle-orm";

import { db } from "@/lib/db";
import { invitation } from "@/lib/db/schema";
import { contains } from "@/lib/db/search";
import { pageWindow } from "@/lib/url/paging";

// The members page's invitations (its members are in `members.ts`). `organizationId` always comes
// from requireOrg().

/**
 * One page of the invitations that can still be accepted (pending and not expired), oldest first,
 * those whose email contains `query` when there is one; `all` counts every one, whatever the search.
 */
export async function listOpenInvitations(organizationId: string, query = "", page = 1) {
  const term = query.trim();
  const open = and(
    eq(invitation.organizationId, organizationId),
    eq(invitation.status, "pending"),
    gt(invitation.expiresAt, new Date()),
  );
  const where = term ? and(open, ilike(invitation.email, contains(term))) : open;

  const [[{ all }], [{ total }]] = await Promise.all([
    db.select({ all: count() }).from(invitation).where(open),
    db.select({ total: count() }).from(invitation).where(where),
  ]);
  const window = pageWindow(page, total);
  const rows = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    })
    .from(invitation)
    .where(where)
    .orderBy(asc(invitation.createdAt), asc(invitation.id))
    .offset(window.offset)
    .limit(window.limit);
  return { rows, all, total, ...window };
}
