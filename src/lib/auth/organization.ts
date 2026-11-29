import "server-only";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/lib/db";

import { SESSION_ENDED_PATH } from "./callback-url";
import { loadOrganizationRoles } from "./organization-roles";
import { hasPermission, type PermissionRequest } from "./permissions";
import { hasRole, type Role } from "./roles";
import { auth } from "./server";
import { getSession } from "./session";

export const NO_ORGANIZATION_PATH = "/organizations/new";

/** The active organization with its members and invitations, or null. One query per request. */
const getActiveOrganization = cache(async () => {
  try {
    return await auth.api.getFullOrganization({ headers: await headers() });
  } catch (error) {
    // A session can still point at an organization the user was removed from; Better Auth
    // answers that with an error rather than null.
    if (error instanceof APIError) return null;
    throw error;
  }
});

/** Every organization the signed-in user belongs to. */
export const listOrganizations = cache(async () =>
  auth.api.listOrganizations({ headers: await headers() }),
);

/**
 * The tenant boundary. Returns the signed-in user, their active organization and their
 * membership in it, or redirects. Org-owned data must be read and written with
 * `organization.id` from here, never with an organization ID sent by the browser:
 *
 *   const { organization } = await requireOrg();
 *   db.select().from(projects).where(eq(projects.organizationId, organization.id));
 *
 * Once per request: a page's layout, its sidebar and each Suspense section call it side by side,
 * and each call would otherwise load the organization's roles again.
 */
export const requireOrg = cache(async () => {
  const session = await getSession();
  if (!session) redirect(SESSION_ENDED_PATH);
  if (!session.session.activeOrganizationId) redirect(NO_ORGANIZATION_PATH);

  const organization = await getActiveOrganization();
  const member = organization?.members.find((m) => m.userId === session.user.id);
  // The active organization was deleted, or the user was removed from it.
  if (!organization || !member) redirect(NO_ORGANIZATION_PATH);
  // Roles the organization defined for itself, so permission checks know them.
  await loadOrganizationRoles(db, organization.id);

  // What's withheld from them in this request travels with the member to every check.
  return {
    user: session.user,
    organization,
    member: { ...member, withheld: await withheldPermissions() },
  };
});

/**
 * Permissions withheld from the signed-in person in this request, from every auth extension's
 * `withheldPermissions` (./extension.ts), merged; empty when none withholds anything.
 */
export const withheldPermissions = cache(async (): Promise<PermissionRequest> => {
  // Loaded when called: the extensions import modules that import this file and ./server.
  const { authExtensions } = await import("./extensions");
  const merged: Record<string, string[]> = {};
  for (const extension of authExtensions) {
    const withheld = await extension.withheldPermissions?.();
    for (const [statement, actions] of Object.entries(withheld ?? {})) {
      merged[statement] = [...new Set([...(merged[statement] ?? []), ...(actions as string[])])];
    }
  }
  return merged as PermissionRequest;
});

/**
 * Like `requireOrg`, but sends members without these permissions (./permissions.ts) back to the
 * dashboard: `await requirePermission({ billing: ["manage"] })`.
 */
export async function requirePermission(request: PermissionRequest) {
  const context = await requireOrg();
  if (!hasPermission(context.member, request)) redirect("/dashboard");
  return context;
}

/**
 * Like `requireOrg`, but sends members below `minimum` back to the dashboard.
 *
 * @deprecated Check a permission with `requirePermission()` instead. Kept so projects built on
 * an earlier version keep compiling after an update; nothing in the kit calls it.
 */
export async function requireOrgRole(minimum: Role) {
  const context = await requireOrg();
  if (!hasRole(context.member.role, minimum)) redirect("/dashboard");
  return context;
}
