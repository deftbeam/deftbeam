import { describe, expect, it } from "vitest";

import { assignableRoles, canManageMember, hasRole, topRole } from "./roles";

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
  it("lets only owners create owners", () => {
    expect(assignableRoles("owner")).toEqual(["owner", "admin", "member"]);
    expect(assignableRoles("admin")).toEqual(["admin", "member"]);
    expect(assignableRoles("member")).toEqual([]);
  });
});

describe("canManageMember", () => {
  it("lets admins manage admins and members but not owners", () => {
    expect(canManageMember("admin", "member")).toBe(true);
    expect(canManageMember("admin", "admin")).toBe(true);
    expect(canManageMember("admin", "owner")).toBe(false);
  });

  it("lets owners manage everyone and members manage no one", () => {
    expect(canManageMember("owner", "owner")).toBe(true);
    expect(canManageMember("member", "member")).toBe(false);
  });
});

describe("topRole", () => {
  it("finds the highest role", () => {
    expect(topRole("owner")).toBe("owner");
    expect(topRole("member,admin")).toBe("admin");
    expect(topRole("unknown")).toBe("member");
  });
});
