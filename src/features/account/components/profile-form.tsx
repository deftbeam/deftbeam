"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { toast } from "@/components/ui/sonner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { profileSchema } from "@/features/auth/schemas";
import { useFormSubmit } from "@/hooks/use-form-submit";
import { useSavedValue } from "@/hooks/use-saved-value";
import { authClient } from "@/lib/auth/client";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const t = useTranslations("account");
  const tFields = useTranslations("auth.fields");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const field = useSavedValue(name);

  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(profileSchema, async (data) => {
    const result = await authClient.updateUser({ name: data.name });
    if (result.error) return errorText(result.error, t("profileFailed"));
    field.markSaved(data.name);
    toast.success(t("profileSaved"));
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <TextField
        name="name"
        label={tFields("name")}
        value={field.value}
        autoComplete="name"
        onChange={field.onChange}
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
      <SubmitButton pending={pending} disabled={!field.changed} className="justify-self-start">
        {t("saveProfile")}
      </SubmitButton>
    </form>
  );
}
