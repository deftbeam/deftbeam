"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { analyticsOptOut } from "@/lib/db/schema";
import { createLogger } from "@/lib/logger";

const log = createLogger("analytics");

export type AnalyticsPreferenceState = { status: "idle" | "saved" | "error" };

/**
 * Turns sending this person's usage on or off, from the /account form: the checkbox `include`
 * is sent only when ticked. It's their own setting, so no role or plan applies.
 */
export async function saveAnalyticsPreference(
  _previous: AnalyticsPreferenceState,
  formData: FormData,
): Promise<AnalyticsPreferenceState> {
  const user = await requireUser();
  const include = formData.get("include") === "on";
  try {
    if (include) await db.delete(analyticsOptOut).where(eq(analyticsOptOut.userId, user.id));
    else await db.insert(analyticsOptOut).values({ userId: user.id }).onConflictDoNothing();
  } catch (error) {
    log.error("saving the analytics preference failed", { error });
    return { status: "error" };
  }
  refresh();
  return { status: "saved" };
}
