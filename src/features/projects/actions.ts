"use server";

import { and, count, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";
import { z } from "zod";

import { recordDeleted } from "@/features/extensions";
import { validate, type FormState } from "@/lib/forms";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { isStaleTab, SHOWN_ORGANIZATION_FIELD } from "@/lib/auth/shown-organization";
import { can, formatLimit } from "@/lib/billing/entitlements";
import { getEntitlements } from "@/lib/billing/server";
import { db } from "@/lib/db";
import { lockOrganization } from "@/lib/db/locks";
import { project } from "@/lib/db/schema";
import { recordEvent } from "@/lib/events/server";

import { createProjectSchema } from "./schemas";

// The pattern every mutation in this app follows. Copy it for your own features:
//   1. Who:     requireOrg() — the session and active organization, never IDs from the form.
//               What isn't about one record also checks isStaleTab(): the form may be in a tab
//               that still shows another organization.
//   2. What:    validate the input with Zod.
//   3. Allowed: check the permission and the plan's entitlement.
//   4. Write:   scope the query to organization.id.
// Then record what happened with recordEvent() (src/lib/events), for features such as an
// activity log.

/** What was typed, sent back with an error: React clears the form after its action runs. */
function typedValues(formData: FormData) {
  return {
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
  };
}

export async function createProject(_previous: FormState, formData: FormData): Promise<FormState> {
  const { user, organization, member } = await requireOrg();
  const values = typedValues(formData);
  if (isStaleTab(organization, formData.get(SHOWN_ORGANIZATION_FIELD))) {
    const t = await getTranslations("authServer");
    return {
      status: "error",
      message: t("switchedElsewhere", { organization: organization.name }),
      values,
    };
  }

  const { data, errors } = validate(createProjectSchema, formData);
  if (errors) return { status: "error", fieldErrors: errors, values };
  // Viewers see projects but create none (src/lib/auth/permissions.ts, `records`).
  if (!hasPermission(member, { records: ["create"] })) {
    return {
      status: "error",
      message: (await getTranslations("projects"))("createNotAllowed"),
      values,
    };
  }

  const { plan } = await getEntitlements(organization.id);
  const created = await db.transaction(async (tx) => {
    await lockOrganization(tx, organization.id);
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

/**
 * The condition that finds a project only if this member may change it: anyone's, or only their
 * own (src/lib/auth/permissions.ts, `records`). Null for a viewer, who changes none, not even
 * projects they created before.
 */
function changeableProject(
  projectId: string,
  { user, organization, member }: Awaited<ReturnType<typeof requireOrg>>,
) {
  const id = z.string().min(1).parse(projectId);
  const inOrganization = and(eq(project.id, id), eq(project.organizationId, organization.id));
  if (hasPermission(member, { records: ["manage-any"] })) return inOrganization;
  if (!hasPermission(member, { records: ["update-own"] })) return null;
  return and(inOrganization, eq(project.createdById, user.id));
}

/**
 * Changes a project's name and description. Its creator and the organization's admins may do
 * this. The form binds the project's ID, which the browser can change: the condition is the check.
 */
export async function updateProject(
  projectId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireOrg();
  const values = typedValues(formData);

  const { data, errors } = validate(createProjectSchema, formData);
  if (errors) return { status: "error", fieldErrors: errors, values };

  const changeable = changeableProject(projectId, context);
  const updated =
    changeable &&
    (await db
      .update(project)
      .set({ name: data.name, description: data.description })
      .where(changeable)
      .returning({ id: project.id }));
  if (!updated?.length) {
    const t = await getTranslations("projects");
    return { status: "error", message: t("notFoundOrNotAllowed"), values };
  }
  await recordEvent({
    type: "project.updated",
    organizationId: context.organization.id,
    actorId: context.user.id,
    target: { type: "project", id: projectId },
    data: { name: data.name },
  });
  refresh();
  return { status: "success" };
}

/** Deletes a project. Its creator and the organization's admins may do this. */
export async function deleteProject(projectId: string): Promise<string | null> {
  const context = await requireOrg();
  const { user, organization } = context;

  const changeable = changeableProject(projectId, context);
  const deleted =
    changeable &&
    (await db.delete(project).where(changeable).returning({ id: project.id, name: project.name }));
  // Same answer for "doesn't exist", "another organization's" and "not yours", so the response
  // reveals nothing about other organizations' data.
  if (!deleted?.length) {
    return (await getTranslations("projects"))("notFoundOrNotAllowed");
  }
  // What other features keep for the project (its attachments, ...) goes with it.
  for (const hook of recordDeleted) {
    await hook({ type: "project", id: projectId, organizationId: organization.id });
  }
  await recordEvent({
    type: "project.deleted",
    organizationId: organization.id,
    actorId: user.id,
    target: { type: "project", id: projectId },
    data: { name: deleted[0]!.name },
  });

  refresh();
  return null;
}
