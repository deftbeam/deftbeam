import type { ExportRow } from "@/lib/data-export/types";

// The fields a person's export takes from each account table, chosen one by one: anything not
// named here (tokens, password hashes, internal IDs) never leaves the database. Plain functions of
// the rows, so ./__tests__/export-rows.test.ts checks them without a database.

type UserRow = {
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  locale: string | null;
  createdAt: Date;
};

export function profileRows(user: UserRow): ExportRow[] {
  return [
    {
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      language: user.locale,
      createdAt: user.createdAt,
    },
  ];
}

/** Linked sign-in methods: which provider, and since when. */
export function signInMethodRows(accounts: { providerId: string; createdAt: Date }[]): ExportRow[] {
  return accounts.map((account) => ({
    method: account.providerId,
    linkedAt: account.createdAt,
  }));
}

export function sessionRows(
  sessions: {
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: Date;
    updatedAt: Date;
    expiresAt: Date;
  }[],
): ExportRow[] {
  return sessions.map((session) => ({
    device: session.userAgent,
    ipAddress: session.ipAddress,
    signedInAt: session.createdAt,
    lastActiveAt: session.updatedAt,
    expiresAt: session.expiresAt,
  }));
}

export function membershipRows(
  memberships: { organization: string; role: string; createdAt: Date }[],
): ExportRow[] {
  return memberships.map((membership) => ({
    organization: membership.organization,
    role: membership.role,
    joinedAt: membership.createdAt,
  }));
}
