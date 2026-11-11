"use server";

import { refresh } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { notificationPreference } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { turnOffEmail } from "@/lib/notifications/server";
import { NOTIFICATION_TYPE_IDS, NOTIFICATION_TYPES } from "@/lib/notifications/types";
import { createLogger } from "@/lib/logger";
import { readUnsubscribeToken } from "@/lib/notifications/unsubscribe";

const log = createLogger("notifications");

export type PreferencesState = { status: "idle" | "saved" | "error" };

/**
 * Saves the person's channels for every type from the /account form: a checkbox named
 * `<type>.inApp` or `<type>.email` is sent only when ticked. Essential types are left out; they
 * always use their defaults.
 */
export async function savePreferences(
  _previous: PreferencesState,
  formData: FormData,
): Promise<PreferencesState> {
  const user = await requireUser();
  const rows = NOTIFICATION_TYPE_IDS.filter((type) => !NOTIFICATION_TYPES[type].essential).map(
    (type) => ({
      userId: user.id,
      type,
      inApp: formData.get(`${type}.inApp`) === "on",
      email: formData.get(`${type}.email`) === "on",
    }),
  );

  try {
    await db.transaction(async (tx) => {
      for (const row of rows) {
        await tx
          .insert(notificationPreference)
          .values(row)
          .onConflictDoUpdate({
            target: [notificationPreference.userId, notificationPreference.type],
            set: { inApp: row.inApp, email: row.email },
          });
      }
    });
  } catch (error) {
    log.error("saving preferences failed", { error });
    return { status: "error" };
  }
  refresh();
  return { status: "saved" };
}

/**
 * The unsubscribe page's button. Needs no session: the signed token from the email says who and
 * which type, and the most it can do is turn that one type of email off.
 */
export async function unsubscribeWithToken(token: string): Promise<"done" | "invalid" | "failed"> {
  const target = readUnsubscribeToken(env.BETTER_AUTH_SECRET, token);
  if (!target) return "invalid";
  try {
    await turnOffEmail(target.userId, target.type);
    return "done";
  } catch (error) {
    log.error("unsubscribe failed", { error });
    return "failed";
  }
}
