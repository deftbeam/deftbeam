"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { useAuthErrorText } from "@/features/auth/error-text";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";

export function CancelInvitationButton({
  invitationId,
  email,
}: {
  invitationId: string;
  email: string;
}) {
  const t = useTranslations("organizations.members");
  const errorText = useAuthErrorText();
  const router = useRouter();

  async function cancel() {
    const result = await authClient.organization.cancelInvitation({ invitationId });
    if (result.error) return errorText(result.error, t("cancelInvitationFailed"));
    router.refresh();
    return null;
  }

  return (
    <ConfirmAction
      size="sm"
      triggerLabel={t("cancelInvitation")}
      triggerAriaLabel={t("cancelInvitationFor", { email })}
      title={t("cancelInvitationTitle", { email })}
      description={t("cancelInvitationDescription")}
      confirmLabel={t("cancelInvitationConfirm")}
      onConfirm={cancel}
    />
  );
}
