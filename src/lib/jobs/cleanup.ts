import { eq, inArray, lt, lte } from "drizzle-orm";

import { blocksDeletion } from "@/lib/billing/entitlements";
import {
  billingAccount,
  billingEvent,
  demoSandbox,
  invitation,
  notification,
  organization,
  organizationDeletion,
  session,
  user,
  verification,
} from "@/lib/db/schema";

import type { Env } from "@/lib/env/schema";
import { createLogger } from "@/lib/logger";

import { defineJob, type JobDatabase } from "./define";
import { organizationCleanups, type OrganizationCleanup } from "./organization-cleanup";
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
 * they own and the sandbox rows, and their accounts. One whose cleanup fails stays for the next run,
 * as in removeDueOrganizations(). Nothing to do unless DEMO_MODE is on, since only the demo creates
 * sandboxes.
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
  const failures: unknown[] = [];
  for (const { organizationId, userIds } of expired) {
    try {
      for (const cleanup of cleanups) {
        await cleanup({ organizationIds: [organizationId], userIds }, context);
      }
      await db.delete(organization).where(eq(organization.id, organizationId));
      await db.delete(user).where(inArray(user.id, userIds));
    } catch (error) {
      log.error("demo sandbox not deleted", { organizationId, error });
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
  return expired.length;
}

/**
 * Deletes the organizations whose deletion came due (an owner chose it 30 days ago; see
 * src/features/organizations/deletion.ts): first what features keep outside the database
 * (`organizationCleanups`), then the organizations, which takes everything they own. One that
 * subscribed again meanwhile keeps going: its deletion is canceled instead, so no paid
 * subscription is left without its organization. One whose cleanup fails (a stored file that can't be
 * deleted, say) stays for the next run without holding up the others; the job then fails, so it's
 * reported.
 */
export async function removeDueOrganizations(
  context: { env: Env; db: JobDatabase },
  now = new Date(),
  cleanups: OrganizationCleanup[] = organizationCleanups,
) {
  const { db } = context;
  const due = await db
    .select({
      organizationId: organizationDeletion.organizationId,
      plan: billingAccount.plan,
      status: billingAccount.status,
      cancelAt: billingAccount.cancelAt,
    })
    .from(organizationDeletion)
    .leftJoin(
      billingAccount,
      eq(billingAccount.organizationId, organizationDeletion.organizationId),
    )
    .where(lte(organizationDeletion.deleteAfter, now));
  const paying = due.filter((row) => blocksDeletion(row)).map((row) => row.organizationId);
  const toDelete = due.filter((row) => !blocksDeletion(row)).map((row) => row.organizationId);
  if (paying.length > 0) {
    await db
      .delete(organizationDeletion)
      .where(inArray(organizationDeletion.organizationId, paying));
    log.warn("organization deletion canceled: subscribed again", { organizationIds: paying });
  }
  const failures: unknown[] = [];
  for (const organizationId of toDelete) {
    try {
      for (const cleanup of cleanups) await cleanup([organizationId], context);
      await db.delete(organization).where(eq(organization.id, organizationId));
    } catch (error) {
      log.error("organization not deleted", { organizationId, error });
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
  return toDelete.length;
}

export const cleanupJob = defineJob<null>({
  name: "cleanup",
  daily: true,
  options: { retryLimit: 2, retryDelay: 600 },
  run: async (_data, { env, db }) => {
    const removed = await removeExpiredRecords(db);
    const sandboxes = await removeExpiredSandboxes({ env, db });
    const organizations = await removeDueOrganizations({ env, db });
    log.info("cleanup done", { removed: { ...removed, sandboxes, organizations } });
  },
});
