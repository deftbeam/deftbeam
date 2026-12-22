"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Link, useRouter } from "@/i18n/navigation";
import { useFormSubmit } from "@/hooks/use-form-submit";
import { authClient } from "@/lib/auth/client";

import { useAuthErrorText } from "../error-text";
import { resetPasswordSchema } from "../schemas";

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Better Auth sends users here with ?token=..., or with ?error=INVALID_TOKEN when the link
  // is expired or already used.
  const token = searchParams.get("token");
  const linkIsInvalid = !token || searchParams.has("error");

  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(
    resetPasswordSchema,
    async (data) => {
      const result = await authClient.resetPassword({ newPassword: data.password, token: token! });
      if (result.error) return errorText(result.error, t("resetPassword.failed"));
      router.push("/sign-in?reset=success");
    },
  );

  if (linkIsInvalid) {
    return (
      <div className="grid gap-6">
        <FormMessage tone="error">{t("resetPassword.invalidLink")}</FormMessage>
        <Link href="/forgot-password" className={buttonVariants({ size: "lg" })}>
          {t("resetPassword.requestNewLink")}
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <TextField
            name="password"
            label={t("fields.newPassword")}
            type="password"
            autoComplete="new-password"
            error={fieldErrors.password}
            required
          />
          <TextField
            name="confirmPassword"
            label={t("fields.confirmNewPassword")}
            type="password"
            autoComplete="new-password"
            error={fieldErrors.confirmPassword}
            required
          />
          <SubmitButton size="lg" pending={pending}>
            {t("resetPassword.submit")}
          </SubmitButton>
        </FieldGroup>
      </form>
    </div>
  );
}
