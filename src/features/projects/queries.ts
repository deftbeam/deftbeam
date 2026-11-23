import "server-only";

import { and, count, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { project, user } from "@/lib/db/schema";

// Every read takes the organization ID from requireOrg() and filters by it. That filter is
// the tenant boundary: without it, one organization could read another's data by guessing IDs.

/** The organization's projects, newest first: all of them, or one page ({ offset, limit }). */
export async function listProjects(
  organizationId: string,
  window?: { offset: number; limit: number },
) {
  const query = db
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
    .where(eq(project.organizationId, organizationId))
    // The ID breaks ties, so a page never repeats or skips a row created in the same instant.
    .orderBy(desc(project.createdAt), desc(project.id));
  return window ? query.offset(window.offset).limit(window.limit) : query;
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

export async function countProjects(organizationId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(project)
    .where(eq(project.organizationId, organizationId));
  return row?.value ?? 0;
}
