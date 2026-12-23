import "server-only";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/lib/db";
import { member, organization, session as sessionTable } from "@/lib/db/schema";

import { SESSION_ENDED_PATH } from "./callback-url";
import { loadOrganizationRoles } from "./organization-roles";
import { hasPermission, type PermissionRequest } from "./permissions";
import { hasRole, type Role } from "./roles";
import { auth } from "./server";
import { getSession } from "./session";

export const NO_ORGANIZATION_PATH = "/organizations/new";

/**
 * An organization with one person's membership in it, or null when it's gone or they aren't in it.
 * Read directly: Better Auth's `getFullOrganization` loads the member list with it and cuts that
 * at 100, so in a larger organization some members weren't found and couldn't open the app.
 */
async function findMembership(organizationId: string, userId: string) {
  const [found] = await db
    .select({ organization, member })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return found ?? null;
}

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
  const { activeOrganizationId } = session.session;
  if (!activeOrganizationId) redirect(NO_ORGANIZATION_PATH);

  const found = await findMembership(activeOrganizationId, session.user.id);
  if (!found) {
    // The active organization was deleted, or the user was removed from it: the session leaves it,
    // so nothing else that reads the session (error reports, analytics) still names it.
    await db
      .update(sessionTable)
      .set({ activeOrganizationId: null })
      .where(eq(sessionTable.id, session.session.id));
    redirect(NO_ORGANIZATION_PATH);
  }
  // Roles the organization defined for itself, so permission checks know them.
  await loadOrganizationRoles(db, found.organization.id);

  // What's withheld from them in this request travels with the member to every check.
  return {
    user: session.user,
    organization: found.organization,
    member: { ...found.member, withheld: await withheldPermissions() },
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
