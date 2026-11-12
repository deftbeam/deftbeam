import "server-only";

import { asc, eq } from "drizzle-orm";

import type { OrganizationExporter } from "@/lib/data-export/types";
import { db } from "@/lib/db";
import { project, user } from "@/lib/db/schema";

import { projectRows } from "./export-rows";

// The projects section of an organization's export (listed in `organizationExporters`): every
// project of that organization, filtered by its ID like every other read here.

export const projectExport: OrganizationExporter = {
  name: "projects",
  async rows(organizationId) {
    return projectRows(
      await db
        .select({
          name: project.name,
          description: project.description,
          createdBy: user.email,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
        })
        .from(project)
        .leftJoin(user, eq(project.createdById, user.id))
        .where(eq(project.organizationId, organizationId))
        .orderBy(asc(project.createdAt)),
    );
  },
};
