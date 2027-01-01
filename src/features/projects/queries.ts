import "server-only";

import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { contains } from "@/lib/db/search";
import { project, user } from "@/lib/db/schema";

// Every read takes the organization ID from requireOrg() and filters by it. That filter is
// the tenant boundary: without it, one organization could read another's data by guessing IDs.

function matching(organizationId: string, query: string): SQL {
  const term = query.trim();
  if (!term) return eq(project.organizationId, organizationId);
  const pattern = contains(term);
  return and(
    eq(project.organizationId, organizationId),
    or(ilike(project.name, pattern), ilike(project.description, pattern)),
  )!;
}

/** The organization's projects, newest first: all of them, or one page ({ offset, limit }). */
export async function listProjects(
  organizationId: string,
  window?: { offset: number; limit: number },
  query = "",
) {
  const rows = db
    .select({
      id: project.id,
      name: project.name,
      description: project.description,
      createdAt: project.createdAt,
      createdById: project.createdById,
      createdByName: user.name,
    })
    .from(project)
    .leftJoin(user, eq(project.createdById, user.id))
    .where(matching(organizationId, query))
    // The ID breaks ties, so a page never repeats or skips a row created in the same instant.
    .orderBy(desc(project.createdAt), desc(project.id));
  return window ? rows.offset(window.offset).limit(window.limit) : rows;
}

export async function getProject(organizationId: string, projectId: string) {
  const [row] = await db
    .select({
      id: project.id,
      name: project.name,
      description: project.description,
      createdAt: project.createdAt,
      createdById: project.createdById,
      createdByName: user.name,
    })
    .from(project)
    .leftJoin(user, eq(project.createdById, user.id))
    .where(and(eq(project.id, projectId), eq(project.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function countProjects(organizationId: string, query = "") {
  const [row] = await db
    .select({ value: count() })
    .from(project)
    .where(matching(organizationId, query));
  return row?.value ?? 0;
}
