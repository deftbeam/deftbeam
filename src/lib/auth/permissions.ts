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
  admin: ac.newRole({
    ...adminAc.statements,
    billing: ["view", "manage"],
    records: ["create", "update-own", "manage-any"],
  }),
  member: ac.newRole({
    ...memberAc.statements,
    records: ["create", "update-own"],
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
