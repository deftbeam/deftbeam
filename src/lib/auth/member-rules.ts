import "server-only";

import { APIError, getSessionFromCtx } from "better-auth/api";
import { and, eq, or } from "drizzle-orm";

import { getTranslator } from "@/i18n/translator";
import { localeOf } from "@/i18n/locale";
import { can } from "@/lib/billing/entitlements";
import { countMembers, countSeats, getEntitlements } from "@/lib/billing/server";
import { db } from "@/lib/db";
import { member, organization, user } from "@/lib/db/schema";

import { translatedError } from "./extension";
import { loadOrganizationRoles } from "./organization-roles";
import { coversRole } from "./permissions";
import { canAssignRoleChange, organizationOfRequest, takesSeat } from "./roles";

// The rules on who may give which role, and the seats roles take, that Better Auth's organization
// plugin doesn't know: it checks that the caller may manage members at all, and that only owners
// touch owners. On top of that, nobody gives a role, or changes or removes someone, holding rights
// they don't have (an admin can't make a billing manager), and viewers take no seat.

type Body = Record<string, unknown> | undefined;
type Context = Parameters<typeof getSessionFromCtx>[0] & { path: string; body?: unknown };

const roleOf = (value: unknown) => (Array.isArray(value) ? value.join(",") : String(value ?? ""));

/** Run before the organization endpoints that give, change or take away a role. */
export async function checkMemberRequest(ctx: Context) {
  const body = ctx.body as Body;
  const path = ctx.path;
  if (
    !body ||
    ![
      "/organization/invite-member",
      "/organization/update-member-role",
      "/organization/remove-member",
    ].includes(path)
  ) {
    return;
  }
  const session = await getSessionFromCtx(ctx);
  // No session, or no organization: Better Auth refuses those itself. The organization is read as
  // Better Auth reads it: an empty ID means the active one, not "none" (which skipped every rule
  // below while Better Auth went ahead in the active organization).
  const organizationId = organizationOfRequest(
    body.organizationId,
    session?.session.activeOrganizationId,
  );
  if (!session || !organizationId) return;
  const [actor] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, session.user.id)));
  if (!actor) return;
  await loadOrganizationRoles(db, organizationId);
  const refuse = () => translatedError("FORBIDDEN", session.user, "roleNotAllowed");

  if (path === "/organization/invite-member") {
    if (!coversRole(actor.role, roleOf(body.role))) throw await refuse();
    return;
  }

  const targetKey = path === "/organization/remove-member" ? body.memberIdOrEmail : body.memberId;
  if (typeof targetKey !== "string") return;
  const [target] = await db
    .select({ role: member.role, userId: member.userId })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organizationId),
        or(eq(member.id, targetKey), eq(user.email, targetKey.toLowerCase())),
      ),
    );
  if (!target) return;
  const isSelf = target.userId === session.user.id;
  // Leaving is removing yourself; Better Auth decides that (the last owner stays).
  if (isSelf && path === "/organization/remove-member") return;

  if (path === "/organization/update-member-role") {
    const newRole = roleOf(body.role);
    if (!canAssignRoleChange({ actorRole: actor.role, targetRole: target.role, newRole, isSelf })) {
      throw await refuse();
    }
    // A viewer given a role that takes a seat needs a free one, as an invitation would.
    if (!takesSeat(target.role) && takesSeat(newRole)) {
      const [{ plan }, seats] = await Promise.all([
        getEntitlements(organizationId),
        countSeats(organizationId),
      ]);
      if (!can(plan, "members", seats)) throw await memberLimitError(session.user, plan);
    }
    return;
  }

  if (
    !canAssignRoleChange({
      actorRole: actor.role,
      targetRole: target.role,
      newRole: target.role,
      isSelf,
    })
  ) {
    throw await refuse();
  }
}

/**
 * An invitation still stands only while whoever sent it could send it now: still a member, with
 * a role that covers the one offered. Otherwise an admin who was removed or demoted could come
 * back, or bring someone in, with the role their earlier invitation gave. Better Auth's
 * `get-invitation` refuses an inviter who left, but `accept-invitation` checks neither.
 */
export async function checkInviterStillAllowed(
  invitation: { organizationId: string; inviterId: string; role: string },
  invitee: object,
) {
  const [inviter] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, invitation.organizationId),
        eq(member.userId, invitation.inviterId),
      ),
    );
  await loadOrganizationRoles(db, invitation.organizationId);
  if (!inviter || !coversRole(inviter.role, invitation.role)) {
    throw await translatedError("FORBIDDEN", invitee, "invitationNoLongerValid");
  }
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The member limit, again, once Better Auth has written a row that takes a seat. Its endpoints
 * write invitations and members outside any transaction of ours, so the check before the write
 * (`beforeCreateInvitation`, `checkSeatToJoin`) can't lock, and requests sent at once all pass
 * it. Here, under a lock on the organization row, the seats are counted again with the new row
 * in them, and a request that went over takes its own row back (`undo`) and is refused. The
 * checks run one at a time and each only withdraws its own row, so exactly as many requests as
 * the plan has room for keep theirs.
 */
export async function keepWithinSeatLimit({
  organizationId,
  counted,
  undo,
  person,
}: {
  organizationId: string;
  /** "seats": members and open invitations (after an invitation); "members" (after joining). */
  counted: "seats" | "members";
  undo: (tx: Transaction) => Promise<unknown>;
  person: object;
}) {
  const { plan } = await getEntitlements(organizationId);
  const over = await db.transaction(async (tx) => {
    await tx
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .for("update");
    const used =
      counted === "seats"
        ? await countSeats(organizationId, tx)
        : await countMembers(organizationId, tx);
    // `can()` asks whether one more fits; the new row is already counted in `used`.
    if (can(plan, "members", used - 1)) return false;
    await undo(tx);
    return true;
  });
  if (over) throw await memberLimitError(person, plan);
}

/** The plan's member limit, for an invitation or a role change that would take a seat. */
export async function memberLimitError(
  person: object,
  plan: Awaited<ReturnType<typeof getEntitlements>>["plan"],
) {
  const t = await getTranslator(localeOf(person));
  return new APIError("FORBIDDEN", {
    message: t("authServer.memberLimit", {
      plan: t(`plans.${plan.id}.name`),
      limit: plan.limits.members,
    }),
  });
}

/**
 * Joining (an accepted invitation, or a member added by the server) takes a seat unless the role
 * is viewer. Better Auth's own `membershipLimit` counts everyone, viewers too, so it's off and this
 * runs from the plugin's hooks instead, with the same error code.
 */
export async function checkSeatToJoin(organizationId: string, role: string | null | undefined) {
  if (!takesSeat(role || "member")) return;
  const [{ plan }, members] = await Promise.all([
    getEntitlements(organizationId),
    countMembers(organizationId),
  ]);
  if (!can(plan, "members", members)) {
    throw new APIError("FORBIDDEN", {
      code: "ORGANIZATION_MEMBERSHIP_LIMIT_REACHED",
      message: "Organization membership limit reached",
    });
  }
}
