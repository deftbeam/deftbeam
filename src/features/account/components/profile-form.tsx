"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { TextField } from "@/features/auth/components/text-field";
import { useAuthErrorText } from "@/features/auth/error-text";
import { profileSchema } from "@/features/auth/schemas";
import { authClient } from "@/lib/auth/client";
import { validate, type FieldErrors } from "@/lib/forms";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error"; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setMessage(null);

    const { data, errors } = validate(profileSchema, new FormData(event.currentTarget));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    const result = await authClient.updateUser({ name: data.name });
    setPending(false);
    if (result.error) {
      setMessage({ tone: "error", text: errorText(result.error, t("profileFailed")) });
      return;
    }
    toast.success(t("profileSaved"));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <TextField
        name="name"
        label={tFields("name")}
        defaultValue={name}
        autoComplete="name"
        error={fieldErrors.name}
        required
      />
      <TextField
        name="email"
        label={tFields("email")}
        type="email"
        defaultValue={email}
        readOnly
        disabled
        aria-describedby="email-help"
      />
      <p id="email-help" className="-mt-2 text-xs text-muted-foreground">
        {t("emailHelp")}
      </p>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Spinner />}
        {t("saveProfile")}
      </Button>
    </form>
  );
}
