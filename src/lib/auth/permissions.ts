import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

// What each organization role may do, as permissions: the one definition behind Better Auth's
// organization endpoints (passed to its plugin in ./server.ts), the app's actions
// (`requirePermission()` in ./organization.ts) and the interface (`hasPermission()`). Code checks
// a permission, never a role's name, the way it checks entitlements, never plan names.
//
// Better Auth's own statements (organization, member, invitation, team, ac) keep its defaults,
// so its endpoints behave as before; the app adds its own below. Not `server-only`: pages and
// client components read it too. ./permissions.test.ts holds the whole table.

export const statements = {
  ...defaultStatements,
  /** The plan and payments: see them, or buy, change and cancel. */
  billing: ["view", "manage"],
  /**
   * A feature's records, like projects: create them, change or delete the ones you created, or
   * change and delete anyone's. A feature with needs of its own adds a statement here.
   */
  records: ["create", "update-own", "manage-any"],
  /** Make someone an owner, or change or remove an owner. */
  owners: ["manage"],
  /** Download everything the organization holds. */
  data: ["export"],
} as const;

const ac = createAccessControl(statements);

export const roles = {
  owner: ac.newRole({
    ...ownerAc.statements,
    billing: ["view", "manage"],
    records: ["create", "update-own", "manage-any"],
    owners: ["manage"],
    data: ["export"],
  }),
  // Runs the team day to day; sees the plan, but the owner (or a billing manager) pays. An
  // admin who should also pay holds both roles ("admin,billing").
  admin: ac.newRole({
    ...adminAc.statements,
    billing: ["view"],
    records: ["create", "update-own", "manage-any"],
  }),
  /** Billing manager: the plan and payments, nothing else. Counts as a seat. */
  billing: ac.newRole({
    ...memberAc.statements,
    billing: ["view", "manage"],
  }),
  member: ac.newRole({
    ...memberAc.statements,
    records: ["create", "update-own"],
  }),
  /** Sees what the organization's pages show and changes nothing. Not a seat (./roles.ts). */
  viewer: ac.newRole({
    ...memberAc.statements,
  }),
};

/** Better Auth's organization plugin takes the access control and the roles as they are. */
export const organizationAccess = { ac, roles };

/** Some actions of some statements, such as `{ billing: ["manage"] }`; all must be allowed. */
export type PermissionRequest = {
  [S in keyof typeof statements]?: (typeof statements)[S][number][];
};

/**
 * Whether a member with this role string may do all of `request`. A member can hold several
 * roles ("admin,member"); one of them allowing it is enough, as in Better Auth. Unknown roles
 * allow nothing.
 */
export function hasPermission(role: string, request: PermissionRequest): boolean {
  return role.split(",").some((name) => {
    const found = roles[name.trim() as keyof typeof roles];
    return found ? found.authorize(request).success : false;
  });
}

/**
 * Whether someone with `actorRole` holds every permission of `role`: what giving a role, or
 * changing or removing someone who has it, requires. Nobody hands out more than they have, so an
 * admin can't make a billing manager or an owner. Unknown roles are never covered.
 */
export function coversRole(actorRole: string, role: string): boolean {
  return role.split(",").every((name) => {
    const found = roles[name.trim() as keyof typeof roles];
    if (!found) return false;
    return Object.entries(found.statements).every(
      ([statement, actions]) =>
        (actions as string[]).length === 0 ||
        hasPermission(actorRole, { [statement]: actions } as PermissionRequest),
    );
  });
}
