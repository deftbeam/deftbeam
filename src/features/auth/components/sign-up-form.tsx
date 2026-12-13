"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { FormMessage } from "@/components/form-message";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldGroup, FieldSeparator } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { getPathname, Link } from "@/i18n/navigation";
import { DEFAULT_SIGNED_IN_PATH, safeCallbackUrl, withCallbackUrl } from "@/lib/auth/callback-url";
import type { CaptchaWidget } from "@/lib/auth/captcha/captcha";
import { authClient } from "@/lib/auth/client";
import type { SocialButton } from "@/lib/auth/providers";

import { validate, type FieldErrors } from "@/lib/forms";

import { useAuthErrorText } from "../error-text";
import { useResetWhenHidden } from "../use-reset-when-hidden";
import { MIN_PASSWORD_LENGTH } from "../password-length";
import { useCaptcha } from "./captcha";
import { SocialButtons } from "./social-buttons";

// The schemas (and zod, ~30 KiB) load when the form is first used, not with the page: public
// pages prefetch this one through their "Sign in" and "Get started" links.
const loadSchemas = () => import("../schemas");
// Started when a field gets focus, so the schemas are usually there by the time it's sent. A
// failure here is shown on submit, which loads them again.
const preloadSchemas = () => void loadSchemas().catch(() => {});

export function SignUpForm({
  providers,
  captcha: captchaWidget,
}: {
  providers: SocialButton[];
  captcha: CaptchaWidget | null;
}) {
  const t = useTranslations("auth");
  const errorText = useAuthErrorText();
  const locale = useLocale();
  // Where to go after confirming the email, e.g. back to an invitation.
  const callbackUrl = safeCallbackUrl(useSearchParams().get("callbackUrl"));
  // The confirmation link lands in the language the user signed up in.
  const localizedCallbackUrl = getPathname({ href: callbackUrl, locale });
  // A new account has no organization yet, so by default the confirmation link goes straight to
  // creating one. /dashboard would send it there too, but that redirect runs while the page
  // streams, as a late full reload that can interrupt someone who has already started typing.
  const confirmationUrl = getPathname({
    href: callbackUrl === DEFAULT_SIGNED_IN_PATH ? "/organizations/new" : callbackUrl,
    locale,
  });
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

    // Read before the await: React's event has no currentTarget after it.
    const formData = new FormData(event.currentTarget);
    setPending(true);
    try {
      const schemas = await loadSchemas().catch(() => null);
      if (!schemas) return setError(t("signUp.failed"));
      const { data, errors } = validate(schemas.signUpSchema, formData);
      if (errors) return setFieldErrors(errors);

      // The verification link lands on `callbackURL`; verifying also signs the user in.
      const result = await authClient.signUp.email({
        ...data,
        // Saved on the account: emails use it.
        locale,
        callbackURL: confirmationUrl,
        fetchOptions: await captcha.fetchOptions(),
      });
      captcha.done();
      if (result.error) setError(errorText(result.error, t("signUp.failed")));
      else {
        setSentTo(data.email);
        resetWhenHidden();
      }
    } finally {
      setPending(false);
    }
  }

  if (sentTo) {
    return (
      <div className="grid gap-6">
        <FormMessage tone="success">
          {t.rich("signUp.sent", {
            email: sentTo,
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </FormMessage>
        <p className="text-center text-sm text-muted-foreground">
          {t("signUp.wrongAddress")}{" "}
          <button
            type="button"
            className="text-foreground underline-offset-4 hover:underline"
            onClick={() => setSentTo(null)}
          >
            {t("signUp.startOver")}
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {error && <FormMessage tone="error">{error}</FormMessage>}

      <SocialButtons providers={providers} callbackUrl={localizedCallbackUrl} onError={setError} />
      {providers.length > 0 && <FieldSeparator>{t("or")}</FieldSeparator>}

      <form onSubmit={onSubmit} onFocus={preloadSchemas} noValidate>
        <FieldGroup>
          <TextField
            name="name"
            label={t("fields.name")}
            autoComplete="name"
            error={fieldErrors.name}
            required
          />
          <TextField
            name="email"
            label={t("fields.email")}
            type="email"
            autoComplete="email"
            error={fieldErrors.email}
            required
          />
          <div className="grid gap-2">
            <TextField
              name="password"
              label={t("fields.password")}
              type="password"
              autoComplete="new-password"
              error={fieldErrors.password}
              required
            />
            {!fieldErrors.password && (
              <FieldDescription>
                {t("fields.passwordHint", { min: MIN_PASSWORD_LENGTH })}
              </FieldDescription>
            )}
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {pending && <Spinner />}
            {t("signUp.submit")}
          </Button>
        </FieldGroup>
        {captcha.element}
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t("signUp.haveAccount")}{" "}
        <Link
          href={withCallbackUrl("/sign-in", callbackUrl)}
          className="text-foreground underline-offset-4 hover:underline"
        >
          {t("signUp.signIn")}
        </Link>
      </p>
    </div>
  );
}
