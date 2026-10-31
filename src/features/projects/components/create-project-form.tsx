"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/features/auth/components/form-message";
import { TextField, useFieldErrorText } from "@/features/auth/components/text-field";

import { createProject } from "../actions";

// A Server Action form: it works before JavaScript loads, and the action re-checks everything
// on the server. React resets the fields after each submit to their default values, so on an
// error the action sends back what was typed and the defaults restore it.
export function CreateProjectForm() {
  const t = useTranslations("projects");
  const errorText = useFieldErrorText();
  const [state, formAction, pending] = useActionState(createProject, { status: "idle" });
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      {state.status === "error" && state.message && (
        <FormMessage tone="error">{state.message}</FormMessage>
      )}
      <TextField
        name="name"
        label={t("nameLabel")}
        defaultValue={values?.name}
        error={errors?.name}
        required
      />
      <Field data-invalid={errors?.description ? true : undefined}>
        <FieldLabel htmlFor="field-description">{t("descriptionLabel")}</FieldLabel>
        <Textarea
          id="field-description"
          name="description"
          rows={3}
          defaultValue={values?.description}
          aria-invalid={errors?.description ? true : undefined}
        />
        {errors?.description && <FieldError>{errorText(errors.description)}</FieldError>}
      </Field>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Spinner />}
        {t("create")}
      </Button>
    </form>
  );
}
