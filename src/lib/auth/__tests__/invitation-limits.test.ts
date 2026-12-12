import { describe, expect, it } from "vitest";

import { INVITATIONS_PER_DAY, invitationLimitReached } from "../invitation-limits";

describe("invitationLimitReached", () => {
  it("allows invitations under both limits", () => {
    expect(invitationLimitReached({ byOrganization: 0, toAddress: 0 })).toBeNull();
    expect(
      invitationLimitReached({
        byOrganization: INVITATIONS_PER_DAY.organization - 1,
        toAddress: INVITATIONS_PER_DAY.address - 1,
      }),
    ).toBeNull();
  });

  it("stops a fourth invitation to the same address", () => {
    expect(
      invitationLimitReached({ byOrganization: 3, toAddress: INVITATIONS_PER_DAY.address }),
    ).toBe("address");
  });

  it("stops the organization at its daily total", () => {
    expect(
      invitationLimitReached({ byOrganization: INVITATIONS_PER_DAY.organization, toAddress: 0 }),
    ).toBe("organization");
  });

  it("names the address first when both are reached", () => {
    expect(
      invitationLimitReached({
        byOrganization: INVITATIONS_PER_DAY.organization,
        toAddress: INVITATIONS_PER_DAY.address,
      }),
    ).toBe("address");
  });
});
