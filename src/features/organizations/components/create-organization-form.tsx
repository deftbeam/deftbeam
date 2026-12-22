"use client";

import { useTranslations } from "next-intl";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextField } from "@/components/text-field";
import { FieldGroup } from "@/components/ui/field";
import { useAuthErrorText } from "@/features/auth/error-text";
import { useFormSubmit } from "@/hooks/use-form-submit";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

import { organizationNameSchema } from "../schemas";
import { slugify } from "../slug";

export function CreateOrganizationForm() {
  const t = useTranslations("organizations");
  const errorText = useAuthErrorText();

  const { onSubmit, pending, fieldErrors, error } = useFormSubmit(
    organizationNameSchema,
    async (data, form) => {
      // Creating an organization also makes it the active one.
      const result = await authClient.organization.create({
        name: data.name,
        slug: slugify(data.name),
      });
      if (result.error) return errorText(result.error, t("new.failed"));
      // A returning visitor must find an empty form.
      form.reset();
      // The new organization is now the active one: a context change, so a full page load. A
      // client-side push could reuse an earlier /dashboard response from before it existed, which
      // redirected here.
      navigateWithFullReload("/dashboard");
    },
  );

  return (
    <div className="grid gap-6">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <TextField
            name="name"
            label={t("nameLabel")}
            placeholder={t("namePlaceholder")}
            autoComplete="organization"
            error={fieldErrors.name}
            required
          />
          <SubmitButton size="lg" pending={pending}>
            {t("new.submit")}
          </SubmitButton>
        </FieldGroup>
      </form>
    </div>
  );
}
