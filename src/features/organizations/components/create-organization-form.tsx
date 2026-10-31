"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { useAuthErrorText } from "@/features/auth/error-text";
import { TextField } from "@/features/auth/components/text-field";
import { validate, type FieldErrors } from "@/lib/forms";
import { authClient } from "@/lib/auth/client";
import { navigateWithFullReload } from "@/lib/navigation";

import { organizationNameSchema } from "../schemas";
import { slugify } from "../slug";

export function CreateOrganizationForm() {
  const t = useTranslations("organizations");
  const errorText = useAuthErrorText();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFieldErrors({});
    setError(null);

    const { data, errors } = validate(organizationNameSchema, new FormData(form));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    // Creating an organization also makes it the active one.
    const result = await authClient.organization.create({
      name: data.name,
      slug: slugify(data.name),
    });
    // Reset even on success: Next.js keeps this page's state for back-navigation, and a
    // returning visitor must find an empty, enabled form.
    setPending(false);
    if (result.error) {
      setError(errorText(result.error, t("new.failed")));
      return;
    }
    form.reset();
    // The new organization is now the active one: a context change, so a full page load. A
    // client-side push could reuse an earlier /dashboard response from before it existed, which
    // redirected here.
    navigateWithFullReload("/dashboard");
  }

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
          <Button type="submit" size="lg" disabled={pending}>
            {pending && <Spinner />}
            {t("new.submit")}
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
