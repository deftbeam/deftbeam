"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { FormMessage } from "@/components/form-message";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { getPathname, Link } from "@/i18n/navigation";
import type { CaptchaWidget } from "@/lib/auth/captcha/captcha";
import { authClient } from "@/lib/auth/client";
import { validate, type FieldErrors } from "@/lib/forms";

import { useAuthErrorText } from "../error-text";
import { useResetWhenHidden } from "../use-reset-when-hidden";
import { forgotPasswordSchema } from "../schemas";
import { useCaptcha } from "./captcha";

export function ForgotPasswordForm({ captcha: captchaWidget }: { captcha: CaptchaWidget | null }) {
  const t = useTranslations("auth");
  const errorText = useAuthErrorText();
  const locale = useLocale();
  const captcha = useCaptcha(captchaWidget);
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // Coming back to this page later starts a new one, not the last "check your email".
  const resetWhenHidden = useResetWhenHidden(() => {
    setSentTo(null);
    setError(null);
    setFieldErrors({});
  });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setError(null);

    const { data, errors } = validate(forgotPasswordSchema, new FormData(event.currentTarget));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: data.email,
        // The emailed link opens the reset page in the language the request was made in.
        redirectTo: getPathname({ href: "/reset-password", locale }),
        fetchOptions: await captcha.fetchOptions(),
      });
      captcha.done();
      if (result.error) setError(errorText(result.error, t("forgotPassword.failed")));
      else {
        setSentTo(data.email);
        resetWhenHidden();
      }
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    // Same message whether or not the account exists, so this page can't be used to find out
    // who has an account.
    return (
      <FormMessage tone="success">
        {t.rich("forgotPassword.sent", {
          email: sentTo,
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </FormMessage>
    );
  }

  return (
    <div className="grid gap-6">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <TextField
            name="email"
            label={t("fields.email")}
            type="email"
            autoComplete="email"
            error={fieldErrors.email}
            required
          />
          <Button type="submit" size="lg" disabled={pending}>
            {pending && <Spinner />}
            {t("forgotPassword.submit")}
          </Button>
        </FieldGroup>
        {captcha.element}
      </form>
      <p className="text-center text-sm text-muted-foreground">
        {t("forgotPassword.remembered")}{" "}
        <Link href="/sign-in" className="text-foreground underline-offset-4 hover:underline">
          {t("forgotPassword.backToSignIn")}
        </Link>
      </p>
    </div>
  );
}
