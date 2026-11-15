import type { JobDatabase } from "@/lib/jobs/define";

import { setOrganizationRoles, type OrganizationRole } from "./permissions";

// Where an organization's own roles come from: one loader per feature that lets organizations
// define roles of their own (custom roles). Empty in a fresh copy, where every member holds a
// preset role (./permissions.ts). Not `server-only`: notifications load them from background
// jobs too, with the job's database.

export const organizationRoleSources: ((
  db: JobDatabase,
  organizationId: string,
) => Promise<OrganizationRole[]>)[] = [];

/**
 * Loads the organization's own roles, so hasPermission() and coversRole() know them for this
 * request. requireOrg() does it for you; code that checks other members' roles without it
 * (notifications, Better Auth hooks) calls it first.
 */
export async function loadOrganizationRoles(db: JobDatabase, organizationId: string) {
  if (organizationRoleSources.length === 0) return;
  const lists = await Promise.all(organizationRoleSources.map((load) => load(db, organizationId)));
  setOrganizationRoles(organizationId, lists.flat());
}
