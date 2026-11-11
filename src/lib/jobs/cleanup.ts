import { inArray, lt } from "drizzle-orm";

import {
  billingEvent,
  demoSandbox,
  invitation,
  notification,
  organization,
  session,
  user,
  verification,
} from "@/lib/db/schema";

import type { Env } from "@/lib/env-schema";
import { createLogger } from "@/lib/logger";

import { defineJob, type JobDatabase } from "./define";
import { sandboxCleanups, type SandboxCleanup } from "./sandbox-cleanup";

const log = createLogger("jobs");

const DAY = 24 * 60 * 60 * 1000;

/**
 * Deletes rows that can no longer be used. Invitations stay for 30 days after they expire, so an
 * old link still says "expired" rather than "not found". Processed webhook events stay for 90 days,
 * well past how long payment providers keep retrying or let you resend an event. Notifications
 * stay for 90 days, read or not; the bell only ever shows the newest ones.
 */
export async function removeExpiredRecords(db: JobDatabase, now = new Date()) {
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  const [invitations, verifications, sessions, billingEvents, notifications] = await Promise.all([
    db
      .delete(invitation)
      .where(lt(invitation.expiresAt, before(30)))
      .returning({ id: invitation.id }),
    db
      .delete(verification)
      .where(lt(verification.expiresAt, now))
      .returning({ id: verification.id }),
    db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id }),
    db
      .delete(billingEvent)
      .where(lt(billingEvent.processedAt, before(90)))
      .returning({ id: billingEvent.id }),
    db
      .delete(notification)
      .where(lt(notification.createdAt, before(90)))
      .returning({ id: notification.id }),
  ]);
  return {
    invitations: invitations.length,
    verifications: verifications.length,
    sessions: sessions.length,
    billingEvents: billingEvents.length,
    notifications: notifications.length,
  };
}

/**
 * Deletes the public demo's expired sandboxes (src/features/demo): first what features keep
 * outside the database (`sandboxCleanups`), then their organizations, which takes everything
 * they own and the sandbox rows, and their accounts. Nothing to do unless DEMO_MODE is on, since
 * only the demo creates sandboxes.
 */
export async function removeExpiredSandboxes(
  context: { env: Env; db: JobDatabase },
  now = new Date(),
  cleanups: SandboxCleanup[] = sandboxCleanups,
) {
  const { db } = context;
  const expired = await db
    .select({ organizationId: demoSandbox.organizationId, userIds: demoSandbox.userIds })
    .from(demoSandbox)
    .where(lt(demoSandbox.expiresAt, now));
  if (expired.length === 0) return 0;
  const sandboxes = {
    organizationIds: expired.map((sandbox) => sandbox.organizationId),
    userIds: expired.flatMap((sandbox) => sandbox.userIds),
  };
  for (const cleanup of cleanups) await cleanup(sandboxes, context);
  await db.delete(organization).where(inArray(organization.id, sandboxes.organizationIds));
  await db.delete(user).where(inArray(user.id, sandboxes.userIds));
  return expired.length;
}

export const cleanupJob = defineJob<null>({
  name: "cleanup",
  daily: true,
  options: { retryLimit: 2, retryDelay: 600 },
  run: async (_data, { env, db }) => {
    const removed = await removeExpiredRecords(db);
    const sandboxes = await removeExpiredSandboxes({ env, db });
    log.info("cleanup done", { removed: { ...removed, sandboxes } });
  },
});
