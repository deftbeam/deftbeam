import { describe, expect, it } from "vitest";

import { cleanRows } from "@/lib/data-export/write";

import { invitationRows, memberRows, organizationRows } from "../export-rows";

const created = new Date("2026-01-02T03:04:05Z");

describe("an organization's export, field by field", () => {
  it("takes the organization's name, slug and logo, not its ID or metadata", () => {
    const stored = {
      id: "org_1",
      name: "Acme",
      slug: "acme",
      logo: null,
      createdAt: created,
      metadata: '{"internal":"note"}',
    };
    const rows = cleanRows(organizationRows(stored));
    expect(rows).toEqual([
      { name: "Acme", slug: "acme", logo: null, createdAt: created.toISOString() },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/org_1|internal/);
  });

  it("lists members by name, email, role and join date, and nothing else of theirs", () => {
    // A full row as a careless join would give it: the mapper must pick, not pass through.
    const stored = {
      id: "member_1",
      userId: "user_1",
      name: "Ada",
      email: "ada@example.com",
      role: "owner",
      createdAt: created,
      password: "$argon2id$v=19$hash",
      token: "session-token",
      locale: "zh",
    };
    const rows = cleanRows(memberRows([stored]));
    expect(rows).toEqual([
      { name: "Ada", email: "ada@example.com", role: "owner", joinedAt: created.toISOString() },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/member_1|user_1|argon2|session-token/);
  });

  it("lists invitations without their ID, which is the link that accepts them", () => {
    const stored = {
      id: "invitation-id-is-the-accept-link",
      organizationId: "org_1",
      inviterId: "user_1",
      email: "new@example.com",
      role: "member",
      status: "pending",
      createdAt: created,
      expiresAt: created,
    };
    const rows = cleanRows(invitationRows([stored]));
    expect(rows).toEqual([
      {
        email: "new@example.com",
        role: "member",
        sentAt: created.toISOString(),
        expiresAt: created.toISOString(),
      },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/accept-link|org_1|user_1/);
  });
});
