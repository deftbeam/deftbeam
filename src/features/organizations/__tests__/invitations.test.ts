import { describe, expect, it } from "vitest";

import { openInvitations } from "../invitations";

describe("openInvitations", () => {
  const now = new Date("2026-10-28T12:00:00Z");

  it("keeps pending invitations that haven't expired", () => {
    const invitations = [
      { id: "open", status: "pending", expiresAt: "2026-10-29T12:00:00Z" },
      { id: "expired", status: "pending", expiresAt: new Date("2026-10-27T12:00:00Z") },
      { id: "accepted", status: "accepted", expiresAt: "2026-10-29T12:00:00Z" },
      { id: "canceled", status: "canceled", expiresAt: "2026-10-29T12:00:00Z" },
    ];
    expect(openInvitations(invitations, now).map((i) => i.id)).toEqual(["open"]);
  });
});
