"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

import { cancelOrganizationDeletion, scheduleOrganizationDeletion } from "../deletion";
import { DELETION_GRACE_DAYS } from "../deletion-dates";
import { useShownOrganization } from "./shown-organization-field";

// After leaving, the session has no active organization, so it goes straight to the page that opens
// or creates another: the dashboard would send them there late, from inside its Suspense boundary.
export function LeaveOrganizationButton({
  organizationId,
  name,
}: {
  organizationId: string;
  name: string;
}) {
  const t = useTranslations("organizations.settings");
  const errorText = useAuthErrorText();

  async function leave() {
    const result = await authClient.organization.leave({ organizationId });
    if (result.error) return errorText(result.error, t("leaveFailed"));
    navigateWithFullReload("/organizations/new");
    return null;
  }

  return (
    <ConfirmAction
      triggerLabel={t("leave")}
      title={t("leaveTitle", { name })}
      description={t("leaveDescription")}
      confirmLabel={t("leaveConfirm")}
      onConfirm={leave}
      // Leaving harms no one else, so it doesn't look like deleting.
      triggerVariant="outline"
    />
  );
}

/** Schedules the organization's deletion (features/organizations/deletion.ts), after typing its name. */
export function DeleteOrganizationButton({ name }: { name: string }) {
  const t = useTranslations("organizations.settings");
  const shownId = useShownOrganization();
  return (
    <ConfirmAction
      triggerLabel={t("delete")}
      title={t("deleteTitle", { name })}
      description={t("deleteDescription", { days: DELETION_GRACE_DAYS })}
      confirmLabel={t("deleteConfirm", { days: DELETION_GRACE_DAYS })}
      confirmText={name}
      onConfirm={() => scheduleOrganizationDeletion(shownId)}
    />
  );
}

/** Cancels a scheduled deletion: the organization stays. */
export function CancelDeletionButton({ name }: { name: string }) {
  const t = useTranslations("organizations.settings");
  const shownId = useShownOrganization();
  return (
    <ConfirmAction
      triggerLabel={t("cancelDeletion")}
      title={t("cancelDeletionTitle", { name })}
      description={t("cancelDeletionDescription")}
      confirmLabel={t("cancelDeletion")}
      onConfirm={() => cancelOrganizationDeletion(shownId)}
      triggerVariant="outline"
    />
  );
}
