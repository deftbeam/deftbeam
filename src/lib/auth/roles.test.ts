import { afterEach, describe, expect, it } from "vitest";

import { setOrganizationRoles } from "./permissions";
import {
  assignableRoles,
  canManageMember,
  hasRole,
  holdsRole,
  ownRoleLabel,
  primaryRole,
  takesSeat,
  topRole,
} from "./roles";

describe("hasRole", () => {
  it("ranks owner above admin above member", () => {
    expect(hasRole("owner", "admin")).toBe(true);
    expect(hasRole("admin", "admin")).toBe(true);
    expect(hasRole("admin", "owner")).toBe(false);
    expect(hasRole("member", "admin")).toBe(false);
    expect(hasRole("member", "member")).toBe(true);
  });

  it("uses the highest of several comma-separated roles", () => {
    expect(hasRole("member, admin", "admin")).toBe(true);
  });

  it("treats unknown roles as having no access", () => {
    expect(hasRole("guest", "member")).toBe(false);
    expect(hasRole("", "member")).toBe(false);
  });
});

describe("assignableRoles", () => {
  it("lets only owners create owners and billing managers", () => {
    expect(assignableRoles("owner")).toEqual(["owner", "admin", "billing", "member", "viewer"]);
    expect(assignableRoles("admin")).toEqual(["admin", "member", "viewer"]);
    expect(assignableRoles("admin,billing")).toEqual(["admin", "billing", "member", "viewer"]);
  });

  it("gives nothing to give to those who can't manage members", () => {
    expect(assignableRoles("billing")).toEqual([]);
    expect(assignableRoles("member")).toEqual([]);
    expect(assignableRoles("viewer")).toEqual([]);
  });
});

describe("canManageMember", () => {
  it("lets admins manage admins and members but not owners", () => {
    expect(canManageMember("admin", "member")).toBe(true);
    expect(canManageMember("admin", "admin")).toBe(true);
    expect(canManageMember("admin", "owner")).toBe(false);
  });

  it("keeps billing managers, alone or with admin, to those who can manage billing", () => {
    expect(canManageMember("admin", "billing")).toBe(false);
    expect(canManageMember("admin", "admin,billing")).toBe(false);
    expect(canManageMember("owner", "admin,billing")).toBe(true);
    expect(canManageMember("admin", "viewer")).toBe(true);
  });

  it("lets owners manage everyone and members manage no one", () => {
    expect(canManageMember("owner", "owner")).toBe(true);
    expect(canManageMember("member", "member")).toBe(false);
    expect(canManageMember("billing", "viewer")).toBe(false);
  });
});

describe("topRole", () => {
  it("finds the highest role", () => {
    expect(topRole("owner")).toBe("owner");
    expect(topRole("member,admin")).toBe("admin");
    expect(topRole("unknown")).toBe("member");
    expect(topRole("billing,admin")).toBe("admin");
  });
});

describe("holdsRole", () => {
  it("finds a role among several", () => {
    expect(holdsRole("admin,billing", "billing")).toBe(true);
    expect(holdsRole("admin", "billing")).toBe(false);
  });
});

describe("takesSeat", () => {
  it("counts everyone but viewers", () => {
    expect(takesSeat("viewer")).toBe(false);
    expect(takesSeat("owner")).toBe(true);
    expect(takesSeat("billing")).toBe(true);
    expect(takesSeat("member")).toBe(true);
    expect(takesSeat("viewer,member")).toBe(true);
  });
});

describe("an organization's own roles", () => {
  afterEach(() => setOrganizationRoles("org-a", []));

  it("are offered after the presets, to those who hold their rights", () => {
    setOrganizationRoles("org-a", [
      {
        organizationId: "org-a",
        name: "payer-q1",
        label: "Payer",
        permissions: { billing: ["manage"] },
      },
    ]);
    expect(assignableRoles("owner", "org-a")).toEqual([
      "owner",
      "admin",
      "billing",
      "member",
      "viewer",
      "payer-q1",
    ]);
    expect(assignableRoles("admin", "org-a")).not.toContain("payer-q1");
    expect(assignableRoles("owner", "org-b")).not.toContain("payer-q1");
  });

  it("are what the picker and the badge show", () => {
    setOrganizationRoles("org-a", [
      {
        organizationId: "org-a",
        name: "payer-q1",
        label: "Payer",
        permissions: { billing: ["manage"] },
      },
    ]);
    expect(primaryRole("payer-q1")).toBe("payer-q1");
    expect(ownRoleLabel("payer-q1")).toBe("Payer");
    expect(primaryRole("admin,billing")).toBe("admin");
    expect(ownRoleLabel("admin")).toBeNull();
  });
});
