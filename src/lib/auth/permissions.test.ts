import { adminAc, memberAc, ownerAc } from "better-auth/plugins/organization/access";
import { describe, expect, it } from "vitest";

import { hasPermission, roles, statements } from "./permissions";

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
    billing: ["view", "manage"],
    records: ["create", "update-own", "manage-any"],
  },
  member: {
    ac: ["read"],
    records: ["create", "update-own"],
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
  });

  it("allow a role string with several roles when any of them allows it", () => {
    expect(hasPermission("member,admin", { billing: ["manage"] })).toBe(true);
    expect(hasPermission("member", { billing: ["manage"] })).toBe(false);
  });

  it("need every requested action", () => {
    expect(hasPermission("admin", { organization: ["update", "delete"] })).toBe(false);
    expect(hasPermission("owner", { organization: ["update", "delete"] })).toBe(true);
  });

  it("allow nothing to an unknown role", () => {
    expect(hasPermission("superuser", { records: ["create"] })).toBe(false);
    expect(hasPermission("", { records: ["create"] })).toBe(false);
  });
});
