"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { TextField } from "@/features/auth/components/text-field";
import { useAuthErrorText } from "@/features/auth/error-text";
import { changePasswordSchema } from "@/features/auth/schemas";
import { authClient } from "@/lib/auth/client";
import { validate, type FieldErrors } from "@/lib/forms";

export function ChangePasswordForm() {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const errorText = useAuthErrorText();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error"; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFieldErrors({});
    setMessage(null);

    const { data, errors } = validate(changePasswordSchema, new FormData(form));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    const result = await authClient.changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.password,
      // A changed password should lock out anyone who knew the old one.
      revokeOtherSessions: true,
    });
    setPending(false);
    if (result.error) {
      setMessage({ tone: "error", text: errorText(result.error, t("passwordFailed")) });
      return;
    }
    form.reset();
    toast.success(t("passwordChanged"));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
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
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Spinner />}
        {t("changePassword")}
      </Button>
    </form>
  );
}
