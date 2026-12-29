import "server-only";

import { APIError, getSessionFromCtx } from "better-auth/api";
import { and, asc, eq, gt, inArray, like, ne, or, sql } from "drizzle-orm";

import { getTranslator } from "@/i18n/translator";
import { localeOf } from "@/i18n/locale";
import { can } from "@/lib/billing/entitlements";
import { countMembers, countSeats, getEntitlements } from "@/lib/billing/server";
import { db } from "@/lib/db";
import { lockOrganization, type Transaction } from "@/lib/db/locks";
import { invitation as invitationTable, member, organization, user } from "@/lib/db/schema";

import { translatedError } from "../extension";
import { loadOrganizationRoles } from "../organization-roles";
import { INVITATIONS_PER_DAY, invitationLimitReached } from "../invitation-limits";
import { coversRole, hasPermission } from "../permissions";
import { canAssignRoleChange, holdsRole, organizationOfRequest, takesSeat } from "../roles";
import { isStaleTab, SHOWN_ORGANIZATION_HEADER } from "../shown-organization";

// The rules on who may give which role, and the seats roles take, that Better Auth's organization
// plugin doesn't know: it checks that the caller may manage members at all, and that only owners
// touch owners. On top of that, nobody gives a role, or changes or removes someone, holding rights
// they don't have (an admin can't make a billing manager), and viewers take no seat.

type Body = Record<string, unknown> | undefined;
type Context = Parameters<typeof getSessionFromCtx>[0] & { path: string; body?: unknown };

/** The endpoints that change an organization, or who is in it, for someone already in it. */
const CHANGES_ORGANIZATION = [
  "/organization/update",
  "/organization/invite-member",
  "/organization/cancel-invitation",
  "/organization/update-member-role",
  "/organization/remove-member",
  "/organization/leave",
];

const roleOf = (value: unknown) => (Array.isArray(value) ? value.join(",") : String(value ?? ""));

/**
 * Refuses a change to an organization other than the one the page shows: another tab switched the
 * session's organization since (../shown-organization.ts). Requests that don't say what they show
 * (a script's, say) go on: Better Auth still checks what the person may do there.
 */
export async function checkShownOrganization(ctx: Context) {
  if (!CHANGES_ORGANIZATION.includes(ctx.path)) return;
  const shown = (ctx.request?.headers ?? ctx.headers)?.get(SHOWN_ORGANIZATION_HEADER);
  if (!shown) return;
  const session = await getSessionFromCtx(ctx);
  const organizationId = organizationOfRequest(
    (ctx.body as Body)?.organizationId,
    session?.session.activeOrganizationId,
  );
  if (!session || !organizationId || !isStaleTab({ id: organizationId }, shown)) return;
  // Only a member learns its name; Better Auth refuses anyone else.
  const [changed] = await db
    .select({ name: organization.name })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, session.user.id)));
  if (!changed) return;
  throw await translatedError("BAD_REQUEST", session.user, "switchedElsewhere", {
    organization: changed.name,
  });
}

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
    // Better Auth's `resend` mails a pending invitation again without its create hooks, so past
    // the daily limits (checkInvitationRate). Inviting again goes through them: cancel, invite.
    if (body.resend) throw await translatedError("BAD_REQUEST", session.user, "invitationResend");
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

/** Whether someone with this role could send this invitation: may invite, and covers the role. */
const couldInvite = (inviterRole: string, role: string) =>
  hasPermission(inviterRole, { invitation: ["create"] }) && coversRole(inviterRole, role);

/**
 * An invitation still stands only while whoever sent it could send it now: still a member who may
 * invite, with a role that covers the one offered. Otherwise an admin who was removed or demoted could come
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
  if (!inviter || !couldInvite(inviter.role, invitation.role)) {
    throw await translatedError("FORBIDDEN", invitee, "invitationNoLongerValid");
  }
}

/**
 * Before someone's account is deleted, the longest-standing other owner of each organization takes
 * over the open invitations they sent: those are the organization's, and would be deleted with the
 * account. An invitation that no longer stands (checkInviterStillAllowed above) isn't taken over,
 * or deleting the account would make it valid again.
 */
export async function handOverInvitations(userId: string) {
  await db.transaction(async (tx) => {
    const sent = await tx
      .select({
        id: invitationTable.id,
        organizationId: invitationTable.organizationId,
        role: invitationTable.role,
        inviterRole: member.role,
      })
      .from(invitationTable)
      .innerJoin(
        member,
        and(
          eq(member.organizationId, invitationTable.organizationId),
          eq(member.userId, invitationTable.inviterId),
        ),
      )
      .where(
        and(
          eq(invitationTable.inviterId, userId),
          eq(invitationTable.status, "pending"),
          gt(invitationTable.expiresAt, new Date()),
        ),
      )
      // A demotion, a removal or an answer to the invitation waits, instead of landing between
      // this check and the update below.
      .for("update");
    for (const organizationId of new Set(sent.map((row) => row.organizationId))) {
      await loadOrganizationRoles(tx, organizationId);
      const standing = sent.filter(
        (row) =>
          row.organizationId === organizationId &&
          couldInvite(row.inviterRole, row.role ?? "member"),
      );
      if (standing.length === 0) continue;
      const candidates = await tx
        .select({ userId: member.userId, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            ne(member.userId, userId),
            like(member.role, "%owner%"),
          ),
        )
        .orderBy(asc(member.createdAt), asc(member.id));
      const owner = candidates.find((candidate) => holdsRole(candidate.role, "owner"));
      // Without another owner the organization is being deleted, and its invitations with it.
      if (!owner) continue;
      const ids = standing.map((row) => row.id);
      await tx
        .update(invitationTable)
        .set({ inviterId: owner.userId })
        .where(inArray(invitationTable.id, ids));
    }
  });
}

/**
 * Someone can be in the organization before they open an invitation to it (added another way, or
 * invited at an address they changed to since). Better Auth's `accept-invitation` doesn't check,
 * and the database refuses a second membership with an error nobody could act on.
 */
export async function checkNotYetMember(organizationId: string, invitee: { id: string }) {
  const [existing] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, invitee.id)));
  if (existing) throw await translatedError("BAD_REQUEST", invitee, "alreadyMember");
}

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
    await lockOrganization(tx, organizationId);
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

/**
 * Refuses an invitation past the daily limits. Canceled invitations count: their email went out.
 * Requests sent at the same moment can each pass by one; this caps abuse, not a paid limit, so it
 * takes no lock.
 */
export async function checkInvitationRate(
  invitation: { organizationId: string; email: string },
  inviter: object,
) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const email = invitation.email.toLowerCase();
  const [sent] = await db
    .select({
      byOrganization: sql<number>`count(*)::int`,
      toAddress: sql<number>`(count(*) filter (where lower(${invitationTable.email}) = ${email}))::int`,
    })
    .from(invitationTable)
    .where(
      and(
        eq(invitationTable.organizationId, invitation.organizationId),
        gt(invitationTable.createdAt, since),
      ),
    );
  const reached = invitationLimitReached(sent ?? { byOrganization: 0, toAddress: 0 });
  if (reached === "address") {
    throw await translatedError("BAD_REQUEST", inviter, "invitationAddressLimit", {
      email,
      limit: INVITATIONS_PER_DAY.address,
    });
  }
  if (reached === "organization") {
    throw await translatedError("BAD_REQUEST", inviter, "invitationDailyLimit", {
      limit: INVITATIONS_PER_DAY.organization,
    });
  }
}
