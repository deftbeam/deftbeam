import { describe, expect, it } from "vitest";

import { cleanRows } from "@/lib/data-export/write";

import { membershipRows, profileRows, sessionRows, signInMethodRows } from "../export-rows";

const created = new Date("2026-01-02T03:04:05Z");

describe("a person's export, field by field", () => {
  it("takes the profile, not internal IDs", () => {
    const row = {
      id: "user_1",
      name: "Ada",
      email: "ada@example.com",
      emailVerified: true,
      image: null,
      locale: "zh",
      createdAt: created,
      updatedAt: created,
    };
    expect(profileRows(row)).toEqual([
      {
        name: "Ada",
        email: "ada@example.com",
        emailVerified: true,
        image: null,
        language: "zh",
        createdAt: created,
      },
    ]);
  });

  it("names linked sign-in methods without their tokens or password hash", () => {
    // Full rows as the account table stores them: the mapper must pick, not pass through.
    const stored = {
      providerId: "credential",
      createdAt: created,
      accountId: "acc_1",
      password: "$argon2id$v=19$hash",
      accessToken: "ya29.access",
      refreshToken: "1//refresh",
      idToken: "eyJ.id",
    };
    const rows = cleanRows(signInMethodRows([stored]));
    expect(rows).toEqual([{ method: "credential", linkedAt: created.toISOString() }]);
    expect(JSON.stringify(rows)).not.toMatch(/argon2|ya29|refresh|eyJ|acc_1/);
  });

  it("lists sessions by device and address, without their token", () => {
    const stored = {
      token: "session-token-secret",
      userAgent: "Firefox",
      ipAddress: "203.0.113.7",
      createdAt: created,
      updatedAt: created,
      expiresAt: created,
    };
    const rows = sessionRows([stored]);
    expect(rows).toEqual([
      {
        device: "Firefox",
        ipAddress: "203.0.113.7",
        signedInAt: created,
        lastActiveAt: created,
        expiresAt: created,
      },
    ]);
    expect(JSON.stringify(rows)).not.toContain("session-token-secret");
  });

  it("lists memberships by organization name and role", () => {
    expect(membershipRows([{ organization: "Acme", role: "owner", createdAt: created }])).toEqual([
      { organization: "Acme", role: "owner", joinedAt: created },
    ]);
  });
});
