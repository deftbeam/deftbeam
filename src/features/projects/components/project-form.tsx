"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TextareaField, TextField } from "@/components/text-field";
import { ShownOrganizationField } from "@/features/organizations/components/shown-organization-field";

import { createProject, updateProject } from "../actions";
import { projectDescriptionTools } from "../form-extensions";

// Adding and editing share this form. It's a Server Action form: it works before JavaScript loads,
// and the action re-checks everything on the server. React resets the fields after each submit to
// their default values, so on an error the action sends back what was typed and the defaults
// restore it.
export function ProjectForm({
  project,
  onSaved,
  cancel,
}: {
  /** The project to change; without one the form creates a project. */
  project?: { id: string; name: string; description: string | null };
  /** Called once the project is saved, e.g. to close the dialog the form sits in. */
  onSaved?: () => void;
  /** A button shown beside submit that dismisses the form. */
  cancel?: React.ReactNode;
}) {
  const t = useTranslations("projects");
  const form = useRef<HTMLFormElement>(null);
  const description = useRef<HTMLTextAreaElement>(null);
  const [state, formAction] = useActionState(
    project ? updateProject.bind(null, project.id) : createProject,
    { status: "idle" },
  );
  const errors = state.status === "error" ? state.fieldErrors : undefined;
  const values = (state.status === "error" && state.values) || {
    name: project?.name,
    description: project?.description ?? undefined,
  };

  useEffect(() => {
    if (state.status === "success") onSaved?.();
  }, [state, onSaved]);

  return (
    <form ref={form} action={formAction} className="grid gap-4" noValidate>
      <ShownOrganizationField />
      {state.status === "error" && state.message && (
        <FormMessage tone="error">{state.message}</FormMessage>
      )}
      <TextField
        name="name"
        label={t("nameLabel")}
        defaultValue={values.name}
        error={errors?.name}
        required
      />
      <div className="grid gap-2">
        <TextareaField
          ref={description}
          name="description"
          label={t("descriptionLabel")}
          rows={3}
          defaultValue={values.description}
          error={errors?.description}
        />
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
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {cancel}
        <SubmitButton>{t(project ? "save" : "create")}</SubmitButton>
      </div>
    </form>
  );
}
