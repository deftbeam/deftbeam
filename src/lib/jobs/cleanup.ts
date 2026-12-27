import { and, eq, inArray, lt, lte, sql } from "drizzle-orm";

import { blocksDeletion } from "@/lib/billing/entitlements";
import { lockOrganization } from "@/lib/db/locks";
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
import { NOTIFICATION_DAYS } from "@/lib/notifications/types";

import { defineJob, type JobDatabase } from "./define";
import { organizationCleanups, type OrganizationCleanup } from "./organization-cleanup";
import { sandboxCleanups, type SandboxCleanup } from "./sandbox-cleanup";

const log = createLogger("jobs");

const DAY = 24 * 60 * 60 * 1000;

/**
 * Deletes rows that can no longer be used. Invitations stay for 30 days after they expire, so an
 * old link still says "expired" rather than "not found". Processed webhook events stay for 90 days,
 * well past how long payment providers keep retrying or let you resend an event. Notifications
 * stay for `NOTIFICATION_DAYS`, read or not, as /notifications says.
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
      .where(lt(notification.createdAt, before(NOTIFICATION_DAYS)))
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
 * (`organizationCleanups`), then the organization, which takes everything it owns. One that
 * subscribed again meanwhile keeps going: its deletion is canceled instead, so no paid
 * subscription is left without its organization. One whose cleanup fails (a stored file that can't be
 * deleted, say) stays for the next run without holding up the others; the job then fails, so it's
 * reported.
 *
 * Each one is looked at again when its turn comes, which can be minutes after the list was read:
 * its owner may have called the deletion off, or subscribed. From then until it's gone, the locks
 * make a cancellation or a payment webhook wait, so neither is accepted for an organization that's
 * being deleted.
 */
export async function removeDueOrganizations(
  context: { env: Env; db: JobDatabase },
  now = new Date(),
  cleanups: OrganizationCleanup[] = organizationCleanups,
) {
  const { env, db } = context;
  const due = await db
    .select({ organizationId: organizationDeletion.organizationId })
    .from(organizationDeletion)
    .where(lte(organizationDeletion.deleteAfter, now));
  const failures: unknown[] = [];
  let deleted = 0;
  for (const { organizationId } of due) {
    try {
      const gone = await db.transaction(async (tx) => {
        // Deleting many stored files can take longer than a hosted database lets a transaction sit
        // idle; cut off there, this deletion would fail the same way every day.
        await tx.execute(sql`set local idle_in_transaction_session_timeout = 0`);
        await lockOrganization(tx, organizationId);
        const [current] = await tx
          .select({
            plan: billingAccount.plan,
            status: billingAccount.status,
            cancelAt: billingAccount.cancelAt,
          })
          .from(organizationDeletion)
          .leftJoin(
            billingAccount,
            eq(billingAccount.organizationId, organizationDeletion.organizationId),
          )
          .where(
            and(
              eq(organizationDeletion.organizationId, organizationId),
              lte(organizationDeletion.deleteAfter, now),
            ),
          )
          .for("update", { of: organizationDeletion });
        if (!current) return false;
        if (blocksDeletion(current)) {
          await tx
            .delete(organizationDeletion)
            .where(eq(organizationDeletion.organizationId, organizationId));
          log.warn("organization deletion canceled: subscribed again", { organizationId });
          return false;
        }
        for (const cleanup of cleanups) await cleanup([organizationId], { env, db: tx });
        await tx.delete(organization).where(eq(organization.id, organizationId));
        return true;
      });
      if (gone) deleted++;
    } catch (error) {
      log.error("organization not deleted", { organizationId, error });
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
  return deleted;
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
