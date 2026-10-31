import type { AppEvent } from "@/lib/events/types";

type Recordable = Omit<AppEvent, "ip" | "at">;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * The event for a successful call to one of Better Auth's organization endpoints, from what the
 * endpoint returned and who called it, or null for endpoints that change nothing worth
 * recording. Better Auth's organization hooks don't say who acted, so ./server.ts calls this from
 * its after-hook, which knows the caller's session.
 */
export function organizationEvent(
  path: string,
  returned: unknown,
  actorId: string | null,
): Recordable | null {
  const body = record(returned);
  if (!body) return null;

  switch (path) {
    case "/organization/invite-member":
    case "/organization/cancel-invitation": {
      const organizationId = text(body.organizationId);
      const id = text(body.id);
      if (!organizationId || !id) return null;
      return {
        type:
          path === "/organization/invite-member" ? "member.invited" : "member.invitationCanceled",
        organizationId,
        actorId,
        target: { type: "invitation", id },
        data: { email: text(body.email) ?? "", role: text(body.role) ?? "" },
      };
    }
    case "/organization/accept-invitation":
    case "/organization/remove-member":
    case "/organization/update-member-role":
    case "/organization/leave": {
      // accept-invitation and remove-member wrap the member; the others return it as is.
      const member = record(body.member) ?? body;
      const organizationId = text(member.organizationId);
      const userId = text(member.userId);
      if (!organizationId || !userId) return null;
      const type = (
        {
          "/organization/accept-invitation": "member.joined",
          "/organization/remove-member": "member.removed",
          "/organization/update-member-role": "member.roleChanged",
          "/organization/leave": "member.left",
        } as const
      )[path];
      return {
        type,
        organizationId,
        actorId,
        target: { type: "user", id: userId },
        data: { role: text(member.role) ?? "" },
      };
    }
    case "/organization/update": {
      const organizationId = text(body.id);
      if (!organizationId) return null;
      return {
        type: "organization.updated",
        organizationId,
        actorId,
        data: { name: text(body.name) ?? "" },
      };
    }
    default:
      return null;
  }
}
