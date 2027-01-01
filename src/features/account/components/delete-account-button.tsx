"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { TextField } from "@/components/text-field";
import { useAuthErrorText } from "@/features/auth/error-text";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

export function DeleteAccountButton({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const tValidation = useTranslations("validation");
  const errorText = useAuthErrorText();
  async function remove(formData: FormData) {
    // Users with a password confirm it (src/lib/auth/internal/account-deletion.ts). Passwordless
    // users (magic link, sign-in providers) need a recent sign-in instead; Better Auth refuses the
    // request otherwise.
    const password = hasPassword ? String(formData.get("password") ?? "") : undefined;
    if (password === "") return { fieldErrors: { password: tValidation("passwordRequired") } };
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
      fields={(fieldErrors) =>
        hasPassword && (
          <TextField
            name="password"
            label={tFields("password")}
            type="password"
            autoComplete="current-password"
            error={fieldErrors.password}
          />
        )
      }
    />
  );
}
