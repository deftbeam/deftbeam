"use server";

import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { refresh } from "next/cache";

import { requireOrg, requirePermission } from "@/lib/auth/organization";
import { isStaleTab } from "@/lib/auth/shown-organization";
import { blocksDeletion } from "@/lib/billing/entitlements";
import { getBillingAccount } from "@/lib/billing/server";
import { db } from "@/lib/db";
import { organizationDeletion } from "@/lib/db/schema";
import { recordEvent } from "@/lib/events/server";
import { notify } from "@/lib/notifications/server";

import { DELETION_GRACE_DAYS, deletionDate } from "./deletion-dates";

// Deleting an organization (Settings > Organization, owners): it's scheduled, not done. For
// DELETION_GRACE_DAYS the organization works as before, with a banner on every page, and any owner
// can cancel; then the daily cleanup job deletes it (src/lib/jobs/cleanup.ts). Every owner is told
// at once. `shownId` is the organization the page's header names (isStaleTab()). Returns an error
// message to show, or null.

export async function scheduleOrganizationDeletion(shownId: string | null): Promise<string | null> {
  const { user, organization } = await requireOrg();
  if (isStaleTab(organization, shownId)) {
    const t = await getTranslations("authServer");
    return t("switchedElsewhere", { organization: organization.name });
  }
  await requirePermission({ organization: ["delete"] });
  // A subscription still paid for would keep charging with no organization left to use it.
  if (blocksDeletion(await getBillingAccount(organization.id))) {
    const t = await getTranslations("organizations.settings");
    return t("cancelSubscriptionFirst");
  }
  const now = new Date();
  const deleteAfter = deletionDate(now);
  const [scheduled] = await db
    .insert(organizationDeletion)
    .values({
      organizationId: organization.id,
      requestedById: user.id,
      requestedAt: now,
      deleteAfter,
    })
    .onConflictDoNothing()
    .returning({ organizationId: organizationDeletion.organizationId });
  // Already scheduled (another owner, a second tab): the first date stands, and everyone was told it.
  if (!scheduled) {
    refresh();
    return null;
  }
  await recordEvent({
    type: "organization.deletionScheduled",
    organizationId: organization.id,
    actorId: user.id,
    data: { deleteAfter: deleteAfter.toISOString() },
  });
  await notify({
    type: "organizationDeletionScheduled",
    organizationId: organization.id,
    to: { permission: { organization: ["delete"] } },
    data: {
      name: user.name,
      organization: organization.name,
      date: deleteAfter.toISOString().slice(0, 10),
      days: String(DELETION_GRACE_DAYS),
    },
  });
  refresh();
  return null;
}

export async function cancelOrganizationDeletion(shownId: string | null): Promise<string | null> {
  const { user, organization } = await requireOrg();
  if (isStaleTab(organization, shownId)) {
    const t = await getTranslations("authServer");
    return t("switchedElsewhere", { organization: organization.name });
  }
  await requirePermission({ organization: ["delete"] });
  const [canceled] = await db
    .delete(organizationDeletion)
    .where(eq(organizationDeletion.organizationId, organization.id))
    .returning({ organizationId: organizationDeletion.organizationId });
  if (canceled) {
    await recordEvent({
      type: "organization.deletionCanceled",
      organizationId: organization.id,
      actorId: user.id,
    });
  }
  refresh();
  return null;
}
