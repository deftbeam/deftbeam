"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { toast } from "@/components/ui/sonner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { validate, type FieldErrors } from "@/lib/forms";
import type { Role } from "@/lib/auth/roles";
import { authClient } from "@/lib/auth/client";

import { inviteMemberSchema } from "../schemas";

export function InviteMemberForm({ roles }: { roles: { name: string; label: string }[] }) {
  const t = useTranslations("organizations.members");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const roleId = useId();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error"; text: string } | null>(null);
  // An invitation is an email that can't be unsent, so the address is shown back once before it
  // goes: a typo would otherwise invite a stranger.
  const [confirming, setConfirming] = useState<{ email: string; role: string } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  function change() {
    setConfirming(null);
    emailRef.current?.focus();
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFieldErrors({});
    setMessage(null);

    const { data, errors } = validate(inviteMemberSchema, new FormData(form));
    if (errors) return setFieldErrors(errors);
    if (!confirming) {
      setConfirming({ email: data.email, role: data.role });
      return;
    }

    setPending(true);
    const result = await authClient.organization.inviteMember({
      email: data.email,
      // The client's types know only the presets; an organization's own role is checked on the
      // server like any other.
      role: data.role as Role,
    });
    setPending(false);
    setConfirming(null);
    if (result.error) {
      setMessage({ tone: "error", text: errorText(result.error, t("inviteFailed")) });
      return;
    }
    form.reset();
    toast.success(t("inviteSent", { email: data.email }));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      {/* Read-only while confirming, not disabled: disabled fields leave the form data. One field
          per row: side by side, a hint or an error under one pushed the other out of line. */}
      <fieldset className="grid min-w-0 gap-4" inert={confirming !== null}>
        <TextField
          name="email"
          label={t("email")}
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="off"
          ref={emailRef}
          error={fieldErrors.email}
          required
        />
        <Field>
          <FieldLabel htmlFor={roleId}>{t("role")}</FieldLabel>
          <NativeSelect
            id={roleId}
            name="role"
            defaultValue="member"
            className="w-full"
            aria-describedby={`${roleId}-hint`}
          >
            {roles.map((role) => (
              <NativeSelectOption key={role.name} value={role.name}>
                {role.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription id={`${roleId}-hint`}>{t("viewerHint")}</FieldDescription>
        </Field>
      </fieldset>
      {confirming ? (
        <>
          <FormMessage tone="info">
            {t("confirmInvite", {
              email: confirming.email,
              role: roles.find((role) => role.name === confirming.role)?.label ?? confirming.role,
            })}
          </FormMessage>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={change}>
              {t("changeInvite")}
            </Button>
            <SubmitButton pending={pending}>{t("confirmSendInvite")}</SubmitButton>
          </div>
        </>
      ) : (
        <Button type="submit" className="sm:justify-self-end">
          {t("sendInvite")}
        </Button>
      )}
    </form>
  );
}
