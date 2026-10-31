"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

export function InvitationActions({ invitationId }: { invitationId: string }) {
  const t = useTranslations("organizations.invitation");
  const errorText = useAuthErrorText();
  const [pending, setPending] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  async function accept() {
    setPending("accept");
    setError(null);
    const result = await authClient.organization.acceptInvitation({ invitationId });
    if (result.error) {
      setError(errorText(result.error, t("acceptFailed")));
      setPending(null);
      return;
    }
    await authClient.organization.setActive({ organizationId: result.data.member.organizationId });
    // Reset even on success: Next.js keeps this page's state for back-navigation.
    setPending(null);
    // Joining makes the organization active: a context change, so a full page load.
    navigateWithFullReload("/dashboard");
  }

  async function decline() {
    setPending("decline");
    setError(null);
    const result = await authClient.organization.rejectInvitation({ invitationId });
    setPending(null);
    if (result.error) setError(errorText(result.error, t("declineFailed")));
    else setDeclined(true);
  }

  if (declined) {
    return <FormMessage tone="success">{t("declined")}</FormMessage>;
  }

  return (
    <div className="grid gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" size="lg" disabled={pending !== null} onClick={decline}>
          {pending === "decline" && <Spinner />}
          {t("decline")}
        </Button>
        <Button size="lg" disabled={pending !== null} onClick={accept}>
          {pending === "accept" && <Spinner />}
          {t("accept")}
        </Button>
      </div>
    </div>
  );
}
