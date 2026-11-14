"use server";

import { and, count, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { z } from "zod";

import { recordDeleted } from "@/features/extensions";
import { validate, type FieldErrors } from "@/lib/forms";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { can, formatLimit } from "@/lib/billing/entitlements";
import { getEntitlements } from "@/lib/billing/server";
import { db } from "@/lib/db";
import { organization as organizationTable, project } from "@/lib/db/schema";
import { recordEvent } from "@/lib/events/server";

import { createProjectSchema } from "./schemas";

// The pattern every mutation in this app follows. Copy it for your own features:
//   1. Who:     requireOrg() — the session and active organization, never IDs from the form.
//   2. What:    validate the input with Zod.
//   3. Allowed: check the permission and the plan's entitlement.
//   4. Write:   scope the query to organization.id.
// Then record what happened with recordEvent() (src/lib/events), for features such as an
// activity log.

export type CreateProjectState =
  | { status: "idle" }
  | { status: "success" }
  | {
      status: "error";
      message?: string;
      fieldErrors?: FieldErrors;
      /** What the user typed, so the form can show it again. */
      values?: Record<string, string>;
    };

export async function createProject(
  _previous: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const { user, organization, member } = await requireOrg();
  const values = {
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
  };

  const { data, errors } = validate(createProjectSchema, formData);
  if (errors) return { status: "error", fieldErrors: errors, values };
  // Viewers see projects but create none (src/lib/auth/permissions.ts, `records`).
  if (!hasPermission(member.role, { records: ["create"] })) {
    return {
      status: "error",
      message: (await getTranslations("projects"))("createNotAllowed"),
      values,
    };
  }

  const { plan } = await getEntitlements(organization.id);
  const created = await db.transaction(async (tx) => {
    // Lock the organization row so two requests at the limit can't both pass the count check.
    await tx
      .select({ id: organizationTable.id })
      .from(organizationTable)
      .where(eq(organizationTable.id, organization.id))
      .for("update");
    const [used] = await tx
      .select({ value: count() })
      .from(project)
      .where(eq(project.organizationId, organization.id));
    if (!can(plan, "projects", used?.value ?? 0)) return null;

    const [row] = await tx
      .insert(project)
      .values({
        organizationId: organization.id,
        name: data.name,
        description: data.description,
        createdById: user.id,
      })
      .returning({ id: project.id });
    return row ?? null;
  });

  if (!created) {
    const t = await getTranslations();
    return {
      status: "error",
      message: t("projects.limitReached", {
        plan: t(`plans.${plan.id}.name`),
        limit: formatLimit(plan.limits.projects, t("common.unlimited")),
      }),
      values,
    };
  }
  await recordEvent({
    type: "project.created",
    organizationId: organization.id,
    actorId: user.id,
    target: { type: "project", id: created.id },
    data: { name: data.name },
  });
  refresh();
  return { status: "success" };
}

/** Deletes a project. Its creator and the organization's admins may do this. */
export async function deleteProject(projectId: string): Promise<string | null> {
  const { user, organization, member } = await requireOrg();
  const id = z.string().min(1).parse(projectId);

  const conditions = [eq(project.id, id), eq(project.organizationId, organization.id)];
  // Anyone's project, or only your own (src/lib/auth/permissions.ts, `records`); a viewer,
  // even one who created projects before, deletes none.
  if (!hasPermission(member.role, { records: ["manage-any"] })) {
    if (!hasPermission(member.role, { records: ["update-own"] })) {
      return (await getTranslations("projects"))("notFoundOrNotAllowed");
    }
    conditions.push(eq(project.createdById, user.id));
  }

  const deleted = await db
    .delete(project)
    .where(and(...conditions))
    .returning({ id: project.id, name: project.name });
  // Same answer for "doesn't exist", "another organization's" and "not yours", so the response
  // reveals nothing about other organizations' data.
  if (deleted.length === 0) {
    return (await getTranslations("projects"))("notFoundOrNotAllowed");
  }
  // What other features keep for the project (its attachments, ...) goes with it.
  for (const hook of recordDeleted) {
    await hook({ type: "project", id, organizationId: organization.id });
  }
  await recordEvent({
    type: "project.deleted",
    organizationId: organization.id,
    actorId: user.id,
    target: { type: "project", id },
    data: { name: deleted[0]!.name },
  });

  refresh();
  return null;
}
