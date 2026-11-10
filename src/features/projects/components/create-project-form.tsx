"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/features/auth/components/form-message";
import { TextField, useFieldErrorText } from "@/features/auth/components/text-field";

import { createProject } from "../actions";
import { projectDescriptionTools } from "../form-extensions";

// A Server Action form: it works before JavaScript loads, and the action re-checks everything
// on the server. React resets the fields after each submit to their default values, so on an
// error the action sends back what was typed and the defaults restore it.
export function CreateProjectForm({
  onCreated,
  cancel,
}: {
  /** Called once the project exists, e.g. to close the dialog the form sits in. */
  onCreated?: () => void;
  /** A button shown beside submit that dismisses the form. */
  cancel?: React.ReactNode;
}) {
  const t = useTranslations("projects");
  const errorText = useFieldErrorText();
  const descriptionId = useId();
  const form = useRef<HTMLFormElement>(null);
  const description = useRef<HTMLTextAreaElement>(null);
  const [state, formAction, pending] = useActionState(createProject, { status: "idle" });
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  useEffect(() => {
    if (state.status === "success") onCreated?.();
  }, [state, onCreated]);

  return (
    <form ref={form} action={formAction} className="grid gap-4" noValidate>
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
        <FieldLabel htmlFor={descriptionId}>{t("descriptionLabel")}</FieldLabel>
        <Textarea
          ref={description}
          id={descriptionId}
          name="description"
          rows={3}
          defaultValue={values?.description}
          aria-invalid={errors?.description ? true : undefined}
        />
        {errors?.description && <FieldError>{errorText(errors.description)}</FieldError>}
        {projectDescriptionTools.map((Tool, index) => (
          <Tool
            key={index}
            getName={() =>
              form.current ? String(new FormData(form.current).get("name") ?? "") : ""
            }
            setDescription={(text) => {
              if (description.current) description.current.value = text;
            }}
          />
        ))}
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {cancel}
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {t("create")}
        </Button>
      </div>
    </form>
  );
}
