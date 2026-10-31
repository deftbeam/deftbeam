"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";

export function CancelInvitationButton({
  invitationId,
  email,
}: {
  invitationId: string;
  email: string;
}) {
  const t = useTranslations("organizations.members");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function cancel() {
    setPending(true);
    const result = await authClient.organization.cancelInvitation({ invitationId });
    setPending(false);
    if (!result.error) router.refresh();
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={cancel}
      aria-label={t("cancelInvitationFor", { email })}
    >
      {pending && <Spinner />}
      {t("cancelInvitation")}
    </Button>
  );
}
