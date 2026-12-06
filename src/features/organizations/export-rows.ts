import type { ExportRow } from "@/lib/data-export/types";

// The fields an organization's export takes from the organization's own tables, chosen one by
// one: members' sessions, notifications and other organizations never come into it. Plain
// functions of the rows, so ./__tests__/export-rows.test.ts checks them without a database.

export function organizationRows(organization: {
  name: string;
  slug: string;
  logo: string | null;
  createdAt: Date;
}): ExportRow[] {
  return [
    {
      name: organization.name,
      slug: organization.slug,
      logo: organization.logo,
      createdAt: organization.createdAt,
    },
  ];
}

/** Who's in it: what the organization needs to run elsewhere, and nothing else of theirs. */
export function memberRows(
  members: { name: string; email: string; role: string; createdAt: Date }[],
): ExportRow[] {
  return members.map((member) => ({
    name: member.name,
    email: member.email,
    role: member.role,
    joinedAt: member.createdAt,
  }));
}

export function invitationRows(
  invitations: { email: string; role: string | null; createdAt: Date; expiresAt: Date }[],
): ExportRow[] {
  return invitations.map((invitation) => ({
    email: invitation.email,
    role: invitation.role,
    sentAt: invitation.createdAt,
    expiresAt: invitation.expiresAt,
  }));
}
