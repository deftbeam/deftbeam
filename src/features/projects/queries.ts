import "server-only";

import { and, count, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { project, user } from "@/lib/db/schema";

// Every read takes the organization ID from requireOrg() and filters by it. That filter is
// the tenant boundary: without it, one organization could read another's data by guessing IDs.

export async function listProjects(organizationId: string) {
  return db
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
    .orderBy(desc(project.createdAt));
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
