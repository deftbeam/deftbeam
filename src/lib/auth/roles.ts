// Organization roles, highest first. Their permissions come from Better Auth's organization
// plugin, which enforces them on every organization endpoint:
//   owner  - everything, including deleting the organization
//   admin  - rename the organization, invite, change roles, remove members
//   member - read-only access to the organization's settings
// The helpers here only decide what the UI shows; the server is the real check.
export const ROLES = ["owner", "admin", "member"] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1 };

function rank(role: string): number {
  // Better Auth stores multiple roles as a comma-separated string ("admin,member").
  return Math.max(0, ...role.split(",").map((r) => RANK[r.trim() as Role] ?? 0));
}

/** True when `role` is at least `minimum`, e.g. hasRole("owner", "admin") === true. */
export function hasRole(role: string, minimum: Role): boolean {
  return rank(role) >= RANK[minimum];
}

/** Roles that a member with `actorRole` may give to others. Only owners can create owners. */
export function assignableRoles(actorRole: string): Role[] {
  if (hasRole(actorRole, "owner")) return ["owner", "admin", "member"];
  if (hasRole(actorRole, "admin")) return ["admin", "member"];
  return [];
}

/** Whether `actorRole` may change or remove a member who has `targetRole`. */
export function canManageMember(actorRole: string, targetRole: string): boolean {
  if (!hasRole(actorRole, "admin")) return false;
  // Admins can't demote or remove owners; only another owner can.
  return hasRole(actorRole, "owner") || !hasRole(targetRole, "owner");
}

/** The highest role in a member's role string; show it with the "roles" messages. */
export function topRole(role: string): Role {
  return ROLES.find((r) => hasRole(role, r)) ?? "member";
}
