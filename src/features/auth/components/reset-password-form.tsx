"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { FormMessage } from "@/components/form-message";
import { TextField } from "@/components/text-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Link, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth/client";
import { validate, type FieldErrors } from "@/lib/forms";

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

  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);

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

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setError(null);

    const { data, errors } = validate(resetPasswordSchema, new FormData(event.currentTarget));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    try {
      const result = await authClient.resetPassword({ newPassword: data.password, token: token! });
      if (result.error) {
        setError(errorText(result.error, t("resetPassword.failed")));
      } else {
        router.push("/sign-in?reset=success");
      }
    } finally {
      setPending(false);
    }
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
          <Button type="submit" size="lg" disabled={pending}>
            {pending && <Spinner />}
            {t("resetPassword.submit")}
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
