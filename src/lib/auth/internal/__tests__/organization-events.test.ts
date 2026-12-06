import { describe, expect, it } from "vitest";

import { organizationEvent } from "../organization-events";

const invitation = {
  id: "inv-1",
  organizationId: "org-1",
  email: "ada@example.com",
  role: "admin",
};
const member = { id: "mem-1", organizationId: "org-1", userId: "user-2", role: "member" };

describe("organizationEvent", () => {
  it("records invitations sent and canceled, with the address and role", () => {
    expect(organizationEvent("/organization/invite-member", invitation)).toEqual({
      type: "member.invited",
      organizationId: "org-1",
      target: { type: "invitation", id: "inv-1" },
      data: { email: "ada@example.com", role: "admin" },
    });
    expect(organizationEvent("/organization/cancel-invitation", invitation)?.type).toBe(
      "member.invitationCanceled",
    );
  });

  it("finds the member whether it's wrapped or returned as is", () => {
    const joined = organizationEvent("/organization/accept-invitation", { invitation, member });
    expect(joined).toMatchObject({ type: "member.joined", target: { type: "user", id: "user-2" } });
    expect(organizationEvent("/organization/remove-member", { member })).toMatchObject({
      type: "member.removed",
      target: { id: "user-2" },
    });
    expect(
      organizationEvent("/organization/update-member-role", { ...member, role: "admin" }),
    ).toMatchObject({ type: "member.roleChanged", data: { role: "admin" } });
    expect(organizationEvent("/organization/leave", member)?.type).toBe("member.left");
  });

  it("records organization changes with the current name", () => {
    expect(organizationEvent("/organization/update", { id: "org-1", name: "New name" })).toEqual({
      type: "organization.updated",
      organizationId: "org-1",
      data: { name: "New name" },
    });
  });

  it("ignores other endpoints and unexpected answers", () => {
    expect(organizationEvent("/organization/list", [member])).toBeNull();
    expect(organizationEvent("/sign-in/email", { token: "t" })).toBeNull();
    expect(organizationEvent("/organization/remove-member", null)).toBeNull();
    expect(organizationEvent("/organization/remove-member", { member: {} })).toBeNull();
    expect(organizationEvent("/organization/invite-member", { id: "inv-1" })).toBeNull();
  });
});
