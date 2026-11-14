import { hasPermission } from "./permissions";

// Organization roles, highest first, for ordering and showing them. What each role may do is
// defined once, as permissions, in ./permissions.ts; check those, never a role's name.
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
  if (hasPermission(actorRole, { owners: ["manage"] })) return ["owner", "admin", "member"];
  if (hasPermission(actorRole, { member: ["update"] })) return ["admin", "member"];
  return [];
}

/** Whether `actorRole` may change or remove a member who has `targetRole`. */
export function canManageMember(actorRole: string, targetRole: string): boolean {
  if (!hasPermission(actorRole, { member: ["update"] })) return false;
  // An owner is changed or removed only by someone who manages owners.
  const targetIsOwner = hasPermission(targetRole, { owners: ["manage"] });
  return !targetIsOwner || hasPermission(actorRole, { owners: ["manage"] });
}

/** The highest role in a member's role string; show it with the "roles" messages. */
export function topRole(role: string): Role {
  return ROLES.find((r) => hasRole(role, r)) ?? "member";
}
