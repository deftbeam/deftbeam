"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { useAuthErrorText } from "@/features/auth/error-text";
import { TextField } from "@/features/auth/components/text-field";
import { validate, type FieldErrors } from "@/lib/forms";
import { authClient } from "@/lib/auth/client";

import { organizationNameSchema } from "../schemas";

export function RenameOrganizationForm({ name }: { name: string }) {
  const t = useTranslations("organizations");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error"; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setMessage(null);

    const { data, errors } = validate(organizationNameSchema, new FormData(event.currentTarget));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    const result = await authClient.organization.update({ data: { name: data.name } });
    setPending(false);
    if (result.error) {
      setMessage({
        tone: "error",
        text: errorText(result.error, t("settings.renameFailed")),
      });
      return;
    }
    toast.success(t("settings.renamed"));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      {/* A name is short: a field as wide as the card made it look like a paragraph to fill. */}
      <div className="grid max-w-sm gap-4">
        <TextField
          name="name"
          label={t("nameLabel")}
          defaultValue={name}
          error={fieldErrors.name}
          required
        />
        <Button type="submit" disabled={pending} className="w-fit">
          {pending && <Spinner />}
          {t("settings.save")}
        </Button>
      </div>
    </form>
  );
}
