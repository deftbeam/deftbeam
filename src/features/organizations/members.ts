import "server-only";

import { and, asc, count, eq, ilike, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { member, user } from "@/lib/db/schema";
import { contains } from "@/lib/db/search";
import { pageWindow } from "@/lib/url/paging";

// Settings > Members, one page at a time: viewers take no seat, so an organization on any plan can
// hold hundreds of members.
// `organizationId` comes from requireOrg(), never from the browser.

/**
 * One page of an organization's members, in the order they joined, those whose name or email
 * contains `query` when there is one; `all` counts every member, whatever the search.
 */
export async function listMembers(organizationId: string, query: string, page = 1) {
  const term = query.trim();
  const inOrganization = eq(member.organizationId, organizationId);
  const where = term
    ? and(inOrganization, or(ilike(user.name, contains(term)), ilike(user.email, contains(term))))
    : inOrganization;

  const [[{ all }], [{ total }]] = await Promise.all([
    db.select({ all: count() }).from(member).where(inOrganization),
    db
      .select({ total: count() })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(where),
  ]);
  const window = pageWindow(page, total);
  const rows = await db
    .select({
      id: member.id,
      userId: member.userId,
      role: member.role,
      createdAt: member.createdAt,
      user: { name: user.name, email: user.email, image: user.image },
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(where)
    .orderBy(asc(member.createdAt), asc(member.id))
    .offset(window.offset)
    .limit(window.limit);
  return { rows, all, total, ...window };
}
