import { adminAc, memberAc, ownerAc } from "better-auth/plugins/organization/access";
import { afterEach, describe, expect, it } from "vitest";

import {
  type PermissionHolder,
  coversRole,
  hasPermission,
  organizationRole,
  organizationRolesOf,
  roles,
  setOrganizationRoles,
  statements,
} from "../permissions";

// The whole table of what each role may do. A change to a role's rights changes this test on
// purpose, in the same commit, with its upgrade note.
const TABLE: Record<keyof typeof roles, Record<string, string[]>> = {
  owner: {
    organization: ["update", "delete"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
    team: ["create", "update", "delete"],
    ac: ["create", "read", "update", "delete"],
    billing: ["view", "manage"],
    records: ["create", "update-own", "manage-any"],
    owners: ["manage"],
    data: ["export"],
  },
  admin: {
    organization: ["update"],
    member: ["create", "update", "delete"],
    invitation: ["create", "cancel"],
    team: ["create", "update", "delete"],
    ac: ["create", "read", "update", "delete"],
    billing: ["view"],
    records: ["create", "update-own", "manage-any"],
  },
  billing: {
    ac: ["read"],
    billing: ["view", "manage"],
  },
  member: {
    ac: ["read"],
    records: ["create", "update-own"],
  },
  viewer: {
    ac: ["read"],
  },
};

const everyPermission = Object.entries(statements).flatMap(([statement, actions]) =>
  actions.map((action) => ({ statement, action })),
);

describe("organization permissions", () => {
  it.each(Object.keys(roles) as (keyof typeof roles)[])("%s has exactly its row", (role) => {
    for (const { statement, action } of everyPermission) {
      const expected = TABLE[role][statement]?.includes(action) ?? false;
      const request = { [statement]: [action] };
      expect({ statement, action, allowed: hasPermission(role, request) }).toEqual({
        statement,
        action,
        allowed: expected,
      });
    }
  });

  // Better Auth's endpoints (invite, remove, change a role, ...) must behave as they did with its
  // default roles.
  it("keep Better Auth's own statements exactly as its default roles have them", () => {
    const own = (statementsOf: object) =>
      Object.fromEntries(
        Object.entries(statementsOf).filter(([key]) =>
          ["organization", "member", "invitation", "team", "ac"].includes(key),
        ),
      );
    expect(own(roles.owner.statements)).toEqual(ownerAc.statements);
    expect(own(roles.admin.statements)).toEqual(adminAc.statements);
    expect(own(roles.member.statements)).toEqual(memberAc.statements);
    // The narrower roles get no more of Better Auth's endpoints than members.
    expect(own(roles.billing.statements)).toEqual(memberAc.statements);
    expect(own(roles.viewer.statements)).toEqual(memberAc.statements);
  });

  it("allow a role string with several roles when any of them allows it", () => {
    expect(hasPermission("admin,billing", { billing: ["manage"] })).toBe(true);
    expect(hasPermission("admin", { billing: ["manage"] })).toBe(false);
  });

  it("need every requested action", () => {
    expect(hasPermission("admin", { organization: ["update", "delete"] })).toBe(false);
    expect(hasPermission("owner", { organization: ["update", "delete"] })).toBe(true);
  });

  it("let someone give a role only when they hold all of its rights", () => {
    expect(coversRole("owner", "billing")).toBe(true);
    expect(coversRole("admin", "billing")).toBe(false);
    expect(coversRole("admin", "admin")).toBe(true);
    expect(coversRole("admin", "member,viewer")).toBe(true);
    expect(coversRole("admin", "owner")).toBe(false);
    expect(coversRole("owner", "superuser")).toBe(false);
  });

  it("allow nothing to an unknown role", () => {
    expect(hasPermission("superuser", { records: ["create"] })).toBe(false);
    expect(hasPermission("", { records: ["create"] })).toBe(false);
  });
});

describe("an organization's own roles", () => {
  const auditor = {
    organizationId: "org-a",
    name: "auditor-x1",
    label: "Auditor",
    permissions: { billing: ["view"] },
  } satisfies Parameters<typeof setOrganizationRoles>[1][number];
  afterEach(() => {
    setOrganizationRoles("org-a", []);
    setOrganizationRoles("org-b", []);
  });

  it("allow nothing until loaded, then exactly their permissions", () => {
    expect(hasPermission("auditor-x1", { billing: ["view"] })).toBe(false);
    setOrganizationRoles("org-a", [auditor]);
    expect(hasPermission("auditor-x1", { billing: ["view"] })).toBe(true);
    expect(hasPermission("auditor-x1", { billing: ["manage"] })).toBe(false);
    expect(organizationRole("auditor-x1")?.label).toBe("Auditor");
  });

  it("are covered only by those holding all their permissions", () => {
    setOrganizationRoles("org-a", [auditor]);
    expect(coversRole("admin", "auditor-x1")).toBe(true);
    expect(coversRole("member", "auditor-x1")).toBe(false);
  });

  it("are replaced per organization, leaving the others", () => {
    setOrganizationRoles("org-a", [auditor]);
    setOrganizationRoles("org-b", [{ ...auditor, organizationId: "org-b", name: "auditor-y2" }]);
    setOrganizationRoles("org-a", []);
    expect(organizationRolesOf("org-a")).toEqual([]);
    expect(organizationRolesOf("org-b").map((role) => role.name)).toEqual(["auditor-y2"]);
  });
});

describe("withheld permissions", () => {
  const owner: PermissionHolder = {
    role: "owner",
    withheld: { billing: ["manage"], data: ["export"] },
  };

  it("refuses what's withheld from the member, whatever their role gives", () => {
    expect(hasPermission(owner, { billing: ["manage"] })).toBe(false);
    expect(hasPermission(owner, { data: ["export"] })).toBe(false);
    expect(hasPermission(owner, { billing: ["view", "manage"] })).toBe(false);
  });

  it("keeps everything else the role gives", () => {
    expect(hasPermission(owner, { billing: ["view"] })).toBe(true);
    expect(hasPermission(owner, { records: ["manage-any"] })).toBe(true);
    expect(hasPermission({ role: "owner", withheld: null }, { billing: ["manage"] })).toBe(true);
  });

  it("never gives what the role doesn't", () => {
    expect(hasPermission({ role: "member", withheld: {} }, { billing: ["manage"] })).toBe(false);
  });
});
