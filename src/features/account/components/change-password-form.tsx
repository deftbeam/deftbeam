"use client";

import { useTranslations } from "next-intl";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { toast } from "@/components/ui/sonner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { changePasswordSchema } from "@/features/auth/schemas";
import { useFormSubmit } from "@/hooks/use-form-submit";
import { authClient } from "@/lib/auth/client";

export function ChangePasswordForm() {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const errorText = useAuthErrorText();

  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(
    changePasswordSchema,
    async (data, form) => {
      const result = await authClient.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.password,
        // A changed password should lock out anyone who knew the old one.
        revokeOtherSessions: true,
      });
      if (result.error) return errorText(result.error, t("passwordFailed"));
      form.reset();
      toast.success(t("passwordChanged"));
    },
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <TextField
        name="currentPassword"
        label={t("currentPassword")}
        type="password"
        autoComplete="current-password"
        error={fieldErrors.currentPassword}
        required
      />
      <TextField
        name="password"
        label={tFields("newPassword")}
        type="password"
        autoComplete="new-password"
        error={fieldErrors.password}
        required
      />
      <TextField
        name="confirmPassword"
        label={tFields("confirmNewPassword")}
        type="password"
        autoComplete="new-password"
        error={fieldErrors.confirmPassword}
        required
      />
      <SubmitButton pending={pending} className="justify-self-start">
        {t("changePassword")}
      </SubmitButton>
    </form>
  );
}
