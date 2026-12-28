"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import { getPathname, Link, useRouter } from "@/i18n/navigation";
import { safeCallbackUrl, withCallbackUrl } from "@/lib/auth/callback-url";
import type { CaptchaWidget } from "@/lib/auth/captcha/captcha";
import { authClient } from "@/lib/auth/client";
import type { SocialButton } from "@/lib/auth/providers";

import { validate, type FieldErrors } from "@/lib/forms";

import { useAuthErrorText, useSignInFailureText } from "../error-text";
import { useResetWhenHidden } from "../use-reset-when-hidden";
import { signInExtensions } from "../sign-in-extensions";
import { useCaptcha } from "./captcha";
import { SocialButtons } from "./social-buttons";

// The schemas (and zod, ~30 KiB) load when the form is first used, not with the page: public
// pages prefetch this one through their "Sign in" and "Get started" links.
const loadSchemas = () => import("../schemas");
type Schemas = Awaited<ReturnType<typeof loadSchemas>>;
// Started when a field gets focus, so the schemas are usually there by the time it's sent. A
// failure here is shown on submit, which loads them again.
const preloadSchemas = () => void loadSchemas().catch(() => {});

type Mode = "password" | "magic-link";

export function SignInForm({
  providers,
  captcha: captchaWidget,
}: {
  providers: SocialButton[];
  captcha: CaptchaWidget | null;
}) {
  const t = useTranslations("auth");
  const errorText = useAuthErrorText();
  const failureText = useSignInFailureText();
  const router = useRouter();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"));
  // Links in emails land in the language the user signed in with, whatever browser opens them.
  const localizedCallbackUrl = getPathname({ href: callbackUrl, locale });
  const passwordWasReset = searchParams.get("reset") === "success";
  const failure = searchParams.get("error");
  const captcha = useCaptcha(captchaWidget);

  const [mode, setMode] = useState<Mode>("password");
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
    linkSent?: boolean;
  } | null>(() => {
    if (passwordWasReset) return { tone: "success", text: t("signIn.passwordReset") };
    return failure ? { tone: "error", text: failureText(failure) } : null;
  });
  // Coming back to this page later doesn't show the last attempt's error or "link sent".
  const resetWhenHidden = useResetWhenHidden(() => {
    setMessage(null);
    setFieldErrors({});
  });

  async function signInWithPassword(formData: FormData, { signInSchema }: Schemas) {
    const { data, errors } = validate(signInSchema, formData);
    if (errors) return setFieldErrors(errors);

    const { data: result, error } = await authClient.signIn.email({
      ...data,
      callbackURL: localizedCallbackUrl,
      fetchOptions: await captcha.fetchOptions(),
    });
    captcha.done();
    const nextStep = signInExtensions
      .map((extension) => extension.nextStep?.(result, callbackUrl))
      .find(Boolean);
    if (nextStep) {
      router.push(nextStep);
      return;
    }
    if (!error) {
      router.push(callbackUrl);
      return;
    }
    // Better Auth re-sends the verification email on this error (`sendOnSignIn`).
    if (error.code === "EMAIL_NOT_VERIFIED") {
      setMessage({ tone: "success", text: t("signIn.confirmEmailFirst") });
    } else {
      setMessage({ tone: "error", text: errorText(error, t("signIn.failed")) });
    }
  }

  async function sendMagicLink(formData: FormData, { magicLinkSchema }: Schemas) {
    const { data, errors } = validate(magicLinkSchema, formData);
    if (errors) return setFieldErrors(errors);

    const { error } = await authClient.signIn.magicLink({
      email: data.email,
      callbackURL: localizedCallbackUrl,
      // A link that expired or was used already comes back here, whatever page it was for.
      errorCallbackURL: getPathname({ href: withCallbackUrl("/sign-in", callbackUrl), locale }),
      fetchOptions: await captcha.fetchOptions(),
    });
    captcha.done();
    setMessage(
      error
        ? { tone: "error", text: errorText(error, t("signIn.linkFailed")) }
        : { tone: "success", text: t("signIn.linkSent", { email: data.email }), linkSent: true },
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setMessage(null);
    setPending(true);
    resetWhenHidden();
    const formData = new FormData(event.currentTarget);
    try {
      const schemas = await loadSchemas().catch(() => null);
      if (!schemas) {
        const failed = mode === "password" ? "signIn.failed" : "signIn.linkFailed";
        return setMessage({ tone: "error", text: t(failed) });
      }
      await (mode === "password"
        ? signInWithPassword(formData, schemas)
        : sendMagicLink(formData, schemas));
    } finally {
      setPending(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setFieldErrors({});
    setMessage(null);
  }

  return (
    <div className="grid gap-6">
      {message && (
        <FormMessage tone={message.tone}>
          {message.text}
          {message.linkSent &&
            signInExtensions.map(
              ({ LinkSentNote }, index) => LinkSentNote && <LinkSentNote key={index} />,
            )}
        </FormMessage>
      )}

      {/* Without any other way to sign in, an "or" divider would separate the form from nothing. */}
      {(providers.length > 0 || signInExtensions.some((extension) => extension.Button)) && (
        <>
          <div className="grid gap-2">
            <SocialButtons
              providers={providers}
              callbackUrl={callbackUrl}
              onError={(text) => setMessage({ tone: "error", text })}
            />
            {signInExtensions.map(
              ({ Button: ExtensionButton }, index) =>
                ExtensionButton && (
                  <ExtensionButton
                    key={index}
                    onSignedIn={() => router.push(callbackUrl)}
                    onError={(text) => setMessage({ tone: "error", text })}
                  />
                ),
            )}
          </div>
          <FieldSeparator>{t("or")}</FieldSeparator>
        </>
      )}

      <form onSubmit={onSubmit} onFocus={preloadSchemas} noValidate>
        <FieldGroup>
          <TextField
            name="email"
            label={t("fields.email")}
            type="email"
            autoComplete="email"
            error={fieldErrors.email}
            required
          />
          {mode === "password" && (
            <TextField
              name="password"
              label={t("fields.password")}
              type="password"
              autoComplete="current-password"
              error={fieldErrors.password}
              required
              labelAction={
                <Link
                  href="/forgot-password"
                  className="text-sm text-muted-foreground hover:underline"
                >
                  {t("signIn.forgotPassword")}
                </Link>
              }
            />
          )}
          <SubmitButton size="lg" pending={pending}>
            {mode === "password" ? t("signIn.submit") : t("signIn.sendLink")}
          </SubmitButton>
          <Button
            type="button"
            variant="ghost"
            onClick={() => switchMode(mode === "password" ? "magic-link" : "password")}
          >
            {mode === "password" ? t("signIn.useMagicLink") : t("signIn.usePassword")}
          </Button>
        </FieldGroup>
        {captcha.element}
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t("signIn.noAccount")}{" "}
        <Link
          href={withCallbackUrl("/sign-up", callbackUrl)}
          className="text-foreground underline-offset-4 hover:underline"
        >
          {t("signIn.signUp")}
        </Link>
      </p>
    </div>
  );
}
