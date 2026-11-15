"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

// After leaving or deleting, the dashboard sends the user to pick or create another
// organization, because the session no longer has a valid active one.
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
    navigateWithFullReload("/dashboard");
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

export function DeleteOrganizationButton({
  organizationId,
  name,
}: {
  organizationId: string;
  name: string;
}) {
  const t = useTranslations("organizations.settings");
  const errorText = useAuthErrorText();

  async function remove() {
    const result = await authClient.organization.delete({ organizationId });
    if (result.error) return errorText(result.error, t("deleteFailed"));
    navigateWithFullReload("/dashboard");
    return null;
  }

  return (
    <ConfirmAction
      triggerLabel={t("delete")}
      title={t("deleteTitle", { name })}
      description={t("deleteDescription")}
      confirmLabel={t("deleteConfirm")}
      confirmText={name}
      onConfirm={remove}
    />
  );
}
