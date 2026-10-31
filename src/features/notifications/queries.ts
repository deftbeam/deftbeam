import "server-only";

import { and, count, desc, eq, isNull, ne } from "drizzle-orm";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { member, notification, notificationPreference } from "@/lib/db/schema";
import { channelsFor, NOTIFICATION_TYPE_IDS, type Channels } from "@/lib/notifications/types";

/**
 * Who is asking, for the notification API routes: the signed-in user and their active
 * organization, or null when either is missing or they're no longer a member. Like requireOrg(),
 * but answers instead of redirecting, since the browser calls these routes with fetch().
 */
export async function currentRecipient() {
  const session = await getSession();
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId) return null;
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.userId, session.user.id), eq(member.organizationId, organizationId)));
  return membership ? { userId: session.user.id, organizationId } : null;
}

export type Recipient = NonNullable<Awaited<ReturnType<typeof currentRecipient>>>;

const mine = ({ userId, organizationId }: Recipient) =>
  and(eq(notification.userId, userId), eq(notification.organizationId, organizationId));

/** The newest notifications in the active organization, and how many are unread. */
export async function listNotifications(recipient: Recipient, limit = 20) {
  const [items, [unread]] = await Promise.all([
    db
      .select({
        id: notification.id,
        type: notification.type,
        data: notification.data,
        readAt: notification.readAt,
        createdAt: notification.createdAt,
      })
      .from(notification)
      .where(mine(recipient))
      .orderBy(desc(notification.createdAt))
      .limit(limit),
    db
      .select({ value: count() })
      .from(notification)
      .where(and(mine(recipient), isNull(notification.readAt))),
  ]);
  return { items, unread: unread?.value ?? 0 };
}

/** Marks one notification read; false when it isn't the recipient's (or doesn't exist). */
export async function markRead(recipient: Recipient, id: string) {
  const updated = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.id, id), mine(recipient)))
    .returning({ id: notification.id });
  return updated.length > 0;
}

export async function markAllRead(recipient: Recipient) {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(mine(recipient), isNull(notification.readAt)));
}

/** Unread counts in the person's other organizations, for the organization switcher. */
export async function unreadElsewhere(userId: string, activeOrganizationId: string) {
  const rows = await db
    .select({ organizationId: notification.organizationId, value: count() })
    .from(notification)
    .where(
      and(
        eq(notification.userId, userId),
        ne(notification.organizationId, activeOrganizationId),
        isNull(notification.readAt),
      ),
    )
    .groupBy(notification.organizationId);
  return Object.fromEntries(rows.map((row) => [row.organizationId, row.value]));
}

/** The channels each type uses for this person: what they saved, or the type's defaults. */
export async function getPreferences(userId: string) {
  const saved = await db
    .select({
      type: notificationPreference.type,
      inApp: notificationPreference.inApp,
      email: notificationPreference.email,
    })
    .from(notificationPreference)
    .where(eq(notificationPreference.userId, userId));
  const byType = new Map(saved.map((row) => [row.type, row]));
  return Object.fromEntries(
    NOTIFICATION_TYPE_IDS.map((type) => [type, channelsFor(type, byType.get(type))]),
  ) as Record<(typeof NOTIFICATION_TYPE_IDS)[number], Channels>;
}
