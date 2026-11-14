import { coversRole, hasPermission } from "./permissions";

// Organization roles, for ordering and showing them. What each role may do is defined once, as
// permissions, in ./permissions.ts; check those, never a role's name.
export const ROLES = ["owner", "admin", "billing", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/** The role that doesn't take a seat: viewers count toward no member limit or price. */
export const FREE_ROLE = "viewer" satisfies Role;

const RANK: Record<Role, number> = { owner: 5, admin: 4, billing: 3, member: 2, viewer: 1 };

function names(role: string): string[] {
  // Better Auth stores multiple roles as a comma-separated string ("admin,billing").
  return role.split(",").map((name) => name.trim());
}

function rank(role: string): number {
  return Math.max(0, ...names(role).map((name) => RANK[name as Role] ?? 0));
}

/**
 * True when `role` is at least `minimum` in the order of ROLES, e.g. hasRole("owner", "admin").
 * For ordering only: access is decided by permissions (./permissions.ts).
 */
export function hasRole(role: string, minimum: Role): boolean {
  return rank(role) >= RANK[minimum];
}

/** The roles a member with `actorRole` may give to others: those whose rights they hold. */
export function assignableRoles(actorRole: string): Role[] {
  if (!hasPermission(actorRole, { member: ["update"] })) return [];
  return ROLES.filter((role) => coversRole(actorRole, role));
}

/**
 * Whether `actorRole` may change or remove a member who has `targetRole`: only someone holding
 * every right the member has, so admins can't touch owners or billing managers.
 */
export function canManageMember(actorRole: string, targetRole: string): boolean {
  return hasPermission(actorRole, { member: ["update"] }) && coversRole(actorRole, targetRole);
}

/** The highest role in a member's role string; show it with the "roles" messages. */
export function topRole(role: string): Role {
  return ROLES.find((r) => names(role).includes(r)) ?? "member";
}

/** Whether a member holds `role` among their roles, e.g. an admin who is also a billing manager. */
export function holdsRole(role: string, name: Role): boolean {
  return names(role).includes(name);
}

/** Whether a member or invitation with this role takes a seat (everyone but viewers does). */
export function takesSeat(role: string): boolean {
  return !names(role).every((name) => name === FREE_ROLE);
}
