import { coversRole, hasPermission, organizationRole, organizationRolesOf } from "./permissions";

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

/**
 * The roles a member with `actorRole` may give to others: those whose rights they hold, presets
 * first, then the organization's own roles (when it has any, as loaded by requireOrg()).
 */
export function assignableRoles(actorRole: string, organizationId?: string): string[] {
  if (!hasPermission(actorRole, { member: ["update"] })) return [];
  const own = organizationId ? organizationRolesOf(organizationId).map((role) => role.name) : [];
  return [...ROLES, ...own].filter((role) => coversRole(actorRole, role));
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

/**
 * The role a member's picker shows: the organization's own role they hold, if any, else their
 * highest preset (an admin who also manages billing shows as admin).
 */
export function primaryRole(role: string): string {
  return names(role).find((name) => organizationRole(name)) ?? topRole(role);
}

/**
 * How to show a role string: the organization's own role's label when it holds one, else null and
 * the caller shows `topRole()` with the "roles" messages.
 */
export function ownRoleLabel(role: string): string | null {
  for (const name of names(role)) {
    const own = organizationRole(name);
    if (own) return own.label;
  }
  return null;
}

/** Whether a member holds `role` among their roles, e.g. an admin who is also a billing manager. */
export function holdsRole(role: string, name: Role): boolean {
  return names(role).includes(name);
}

/**
 * The organization a Better Auth member endpoint (invite, change a role, remove) acts on, read the
 * way Better Auth reads it: `body.organizationId || activeOrganizationId`, so an empty ID means
 * the active organization. A rule that read it differently would check one organization, or none,
 * while Better Auth changes another.
 */
export function organizationOfRequest(
  requested: unknown,
  activeOrganizationId: string | null | undefined,
): string | null {
  if (typeof requested === "string" && requested) return requested;
  return activeOrganizationId || null;
}

/** Whether a member or invitation with this role takes a seat (everyone but viewers does). */
export function takesSeat(role: string): boolean {
  return !names(role).every((name) => name === FREE_ROLE);
}

/**
 * Whether `actorRole` may assign `newRole` to `targetRole` (or to themselves when `isSelf`).
 * Updating yourself still requires holding every right of `newRole`, preventing self-escalation.
 */
export function canAssignRoleChange({
  actorRole,
  targetRole,
  newRole,
  isSelf,
}: {
  actorRole: string;
  targetRole: string;
  newRole: string;
  isSelf: boolean;
}): boolean {
  if (!isSelf && !canManageMember(actorRole, targetRole)) return false;
  return coversRole(actorRole, newRole);
}

/**
 * Finds the organizations where a user holds `owner` (including composite roles like
 * `"owner,billing"`) and is the sole owner remaining, so account deletion must be blocked.
 */
export function findSoleOwnedOrganizations(
  memberships: readonly { organizationId: string; name: string; role: string }[],
  orgRolesByOrgId: Map<string, readonly string[]>,
): { organizationId: string; name: string }[] {
  return memberships.filter((entry) => {
    if (!holdsRole(entry.role, "owner")) return false;
    const roles = orgRolesByOrgId.get(entry.organizationId) ?? [];
    const ownerCount = roles.filter((role) => holdsRole(role, "owner")).length;
    return ownerCount <= 1;
  });
}
