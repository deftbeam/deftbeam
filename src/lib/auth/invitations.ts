import "server-only";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";

import { db } from "@/lib/db";

import { loadOrganizationRoles } from "./organization-roles";
import { auth } from "./server";

export type InvitationLookup =
  | {
      status: "ok";
      invitation: { id: string; organizationName: string; inviterEmail: string; role: string };
    }
  | { status: "wrong-recipient" }
  | { status: "invalid" };

/**
 * Loads an invitation addressed to the signed-in user. Better Auth refuses to show an
 * invitation to anyone but its recipient, and rejects expired or already-used ones.
 */
export async function getInvitationForCurrentUser(id: string): Promise<InvitationLookup> {
  try {
    const invitation = await auth.api.getInvitation({ query: { id }, headers: await headers() });
    if (invitation.status !== "pending") return { status: "invalid" };
    // The invitee isn't a member yet, so requireOrg() hasn't loaded the role they're given.
    await loadOrganizationRoles(db, invitation.organizationId);
    return {
      status: "ok",
      invitation: {
        id: invitation.id,
        organizationName: invitation.organizationName,
        inviterEmail: invitation.inviterEmail,
        role: invitation.role,
      },
    };
  } catch (error) {
    if (error instanceof APIError && error.status === "FORBIDDEN") {
      return { status: "wrong-recipient" };
    }
    if (error instanceof APIError) return { status: "invalid" };
    throw error;
  }
}
