"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { useAuthErrorText } from "@/features/auth/error-text";
import { TextField } from "@/features/auth/components/text-field";
import { validate, type FieldErrors } from "@/lib/forms";
import { authClient } from "@/lib/auth/client";
import type { Role } from "@/lib/auth/roles";

import { inviteMemberSchema } from "../schemas";

export function InviteMemberForm({ roles }: { roles: Role[] }) {
  const t = useTranslations("organizations.members");
  const tRoles = useTranslations("roles");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const roleId = useId();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFieldErrors({});
    setMessage(null);

    const { data, errors } = validate(inviteMemberSchema, new FormData(form));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    const result = await authClient.organization.inviteMember({
      email: data.email,
      role: data.role,
    });
    setPending(false);
    if (result.error) {
      setMessage({ tone: "error", text: errorText(result.error, t("inviteFailed")) });
      return;
    }
    form.reset();
    setMessage({ tone: "success", text: t("inviteSent", { email: data.email }) });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <TextField
          name="email"
          label={t("email")}
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="off"
          error={fieldErrors.email}
          required
        />
        <Field>
          <FieldLabel htmlFor={roleId}>{t("role")}</FieldLabel>
          <NativeSelect id={roleId} name="role" defaultValue="member">
            {roles.map((role) => (
              <NativeSelectOption key={role} value={role}>
                {tRoles(role)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">{t("viewerHint")}</p>
      <Button type="submit" disabled={pending} className="sm:justify-self-end">
        {pending && <Spinner />}
        {t("sendInvite")}
      </Button>
    </form>
  );
}
