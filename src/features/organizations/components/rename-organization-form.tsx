"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { toast } from "@/components/ui/sonner";
import { useAuthErrorText } from "@/features/auth/error-text";
import { useFormSubmit } from "@/hooks/use-form-submit";
import { useSavedValue } from "@/hooks/use-saved-value";
import { authClient } from "@/lib/auth/client";

import { organizationNameSchema } from "../schemas";

export function RenameOrganizationForm({ name }: { name: string }) {
  const t = useTranslations("organizations");
  const errorText = useAuthErrorText();
  const router = useRouter();
  const field = useSavedValue(name);

  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(
    organizationNameSchema,
    async (data) => {
      const result = await authClient.organization.update({ data: { name: data.name } });
      if (result.error) return errorText(result.error, t("settings.renameFailed"));
      field.markSaved(data.name);
      toast.success(t("settings.renamed"));
      router.refresh();
    },
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {/* A name is short: a field as wide as the card made it look like a paragraph to fill. */}
      <div className="grid max-w-sm gap-4">
        <TextField
          name="name"
          label={t("nameLabel")}
          defaultValue={name}
          onChange={field.onChange}
          error={fieldErrors.name}
          required
        />
        <SubmitButton pending={pending} disabled={!field.changed} className="w-fit">
          {t("settings.save")}
        </SubmitButton>
      </div>
    </form>
  );
}
