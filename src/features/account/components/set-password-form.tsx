"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { TextField } from "@/features/auth/components/text-field";
import { resetPasswordSchema } from "@/features/auth/schemas";
import { validate, type FieldErrors } from "@/lib/forms";
import { navigateWithFullReload } from "@/lib/navigation";

import { setPassword } from "../actions";

/**
 * For someone with no password (they sign in with magic links or a sign-in provider): adds one,
 * so email and password work too. On success the page reloads in full, so everything on it that
 * depends on having a password (changing it, deleting the account) sees the new one.
 *
 * The fields are checked here first and the action is called by hand: a form submitted through
 * its `action` prop is cleared afterwards, so a mismatch would wipe both passwords.
 */
export function SetPasswordForm() {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const [state, formAction, actionPending] = useActionState(setPassword, { status: "idle" });
  const [transitionPending, startTransition] = useTransition();
  const [checked, setChecked] = useState<FieldErrors>({});
  const pending = actionPending || transitionPending;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const { errors: found } = validate(resetPasswordSchema, formData);
    setChecked(found ?? {});
    if (!found) startTransition(() => formAction(formData));
  }

  useEffect(() => {
    if (state.status === "success") navigateWithFullReload("/account?password=set#password");
  }, [state]);

  const errors = { ...(state.status === "error" ? state.fieldErrors : {}), ...checked };
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.status === "error" && state.message && (
        <FormMessage tone="error">{state.message}</FormMessage>
      )}
      <TextField
        name="password"
        label={tFields("newPassword")}
        type="password"
        autoComplete="new-password"
        error={errors.password}
        required
      />
      <TextField
        name="confirmPassword"
        label={tFields("confirmNewPassword")}
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword}
        required
      />
      <Button
        type="submit"
        disabled={pending || state.status === "success"}
        className="justify-self-start"
      >
        {pending && <Spinner />}
        {t("setPassword")}
      </Button>
    </form>
  );
}
