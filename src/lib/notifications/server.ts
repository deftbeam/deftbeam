import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { notificationPreference } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/send";
import { env } from "@/lib/env";

import { notifyMembers, type NotifyOptions } from "./members";
import { channelsFor, NOTIFICATION_TYPES, type NotificationType } from "./types";

export type { NotifyOptions };

/**
 * Tells members of an organization about something: an in-app notification and an email, each
 * when the person wants it (src/lib/notifications/types.ts has the defaults). Only current
 * members are told. Delivery problems are logged, not thrown, so the action that caused the
 * notification never fails because of it; call it inside `after()` where a request waits. Jobs
 * use notifyMembers() from ./members.ts instead.
 */
export async function notify(options: NotifyOptions) {
  await notifyMembers({ db, env, sendEmail }, options);
}

/** Turns one type of email off for a person, keeping their in-app choice. */
export async function turnOffEmail(userId: string, type: NotificationType) {
  if (NOTIFICATION_TYPES[type].essential) return;
  const [saved] = await db
    .select({ inApp: notificationPreference.inApp, email: notificationPreference.email })
    .from(notificationPreference)
    .where(and(eq(notificationPreference.userId, userId), eq(notificationPreference.type, type)));
  const { inApp } = channelsFor(type, saved);
  await db
    .insert(notificationPreference)
    .values({ userId, type, inApp, email: false })
    .onConflictDoUpdate({
      target: [notificationPreference.userId, notificationPreference.type],
      set: { email: false },
    });
}
