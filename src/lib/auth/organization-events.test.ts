import { describe, expect, it } from "vitest";

import { organizationEvent } from "./organization-events";

const invitation = {
  id: "inv-1",
  organizationId: "org-1",
  email: "ada@example.com",
  role: "admin",
};
const member = { id: "mem-1", organizationId: "org-1", userId: "user-2", role: "member" };

describe("organizationEvent", () => {
  it("records invitations sent and canceled, with the address and role", () => {
    expect(organizationEvent("/organization/invite-member", invitation, "user-1")).toEqual({
      type: "member.invited",
      organizationId: "org-1",
      actorId: "user-1",
      target: { type: "invitation", id: "inv-1" },
      data: { email: "ada@example.com", role: "admin" },
    });
    expect(organizationEvent("/organization/cancel-invitation", invitation, "user-1")?.type).toBe(
      "member.invitationCanceled",
    );
  });

  it("finds the member whether it's wrapped or returned as is", () => {
    const joined = organizationEvent(
      "/organization/accept-invitation",
      { invitation, member },
      "user-2",
    );
    expect(joined).toMatchObject({ type: "member.joined", target: { type: "user", id: "user-2" } });
    expect(organizationEvent("/organization/remove-member", { member }, "user-1")).toMatchObject({
      type: "member.removed",
      actorId: "user-1",
      target: { id: "user-2" },
    });
    expect(
      organizationEvent("/organization/update-member-role", { ...member, role: "admin" }, "user-1"),
    ).toMatchObject({ type: "member.roleChanged", data: { role: "admin" } });
    expect(organizationEvent("/organization/leave", member, "user-2")?.type).toBe("member.left");
  });

  it("records organization changes with the current name", () => {
    expect(
      organizationEvent("/organization/update", { id: "org-1", name: "New name" }, "user-1"),
    ).toEqual({
      type: "organization.updated",
      organizationId: "org-1",
      actorId: "user-1",
      data: { name: "New name" },
    });
  });

  it("ignores other endpoints and unexpected answers", () => {
    expect(organizationEvent("/organization/list", [member], "user-1")).toBeNull();
    expect(organizationEvent("/sign-in/email", { token: "t" }, null)).toBeNull();
    expect(organizationEvent("/organization/remove-member", null, "user-1")).toBeNull();
    expect(organizationEvent("/organization/remove-member", { member: {} }, "user-1")).toBeNull();
    expect(organizationEvent("/organization/invite-member", { id: "inv-1" }, "user-1")).toBeNull();
  });
});
