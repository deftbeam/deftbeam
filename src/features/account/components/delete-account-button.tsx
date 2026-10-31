"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

export function DeleteAccountButton({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const errorText = useAuthErrorText();
  async function remove(formData: FormData) {
    // Users with a password confirm it. Passwordless users (magic link, sign-in providers) need a
    // recent sign-in instead; Better Auth refuses the request otherwise.
    const password = hasPassword ? String(formData.get("password") ?? "") : undefined;
    const result = await authClient.deleteUser(password ? { password } : {});
    if (result.error) {
      return errorText(result.error, t("deleteFailed"));
    }
    navigateWithFullReload("/");
    return null;
  }

  return (
    <ConfirmAction
      triggerLabel={t("delete")}
      title={t("deleteTitle")}
      description={t("deleteDescription")}
      confirmLabel={t("deleteConfirm")}
      confirmText={t("deletePhrase")}
      onConfirm={remove}
      fields={
        hasPassword && (
          <div className="grid gap-2">
            <Label htmlFor="delete-password">{tFields("password")}</Label>
            <Input
              id="delete-password"
              name="password"
              type="password"
              autoComplete="current-password"
            />
          </div>
        )
      }
    />
  );
}
