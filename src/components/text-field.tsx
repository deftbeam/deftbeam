import { useTranslations } from "next-intl";
import { useId } from "react";

import { PasswordInput } from "@/components/password-input";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { NOT_FOR_PASSWORD_MANAGERS } from "@/lib/password-managers";
import { MIN_PASSWORD_LENGTH } from "@/features/auth/password-length";

/**
 * Turns a field error into text: schemas and actions report keys of the "validation" messages,
 * and anything else (a message that's already translated) is shown as it is.
 */
export function useFieldErrorText() {
  const t = useTranslations("validation");
  return (error: string | undefined) => {
    if (!error) return error;
    // The error arrives as a string at run time; `t.has()` is what checks it's one of the keys.
    const key = error as Parameters<typeof t>[0];
    return t.has(key) ? t(key, { min: MIN_PASSWORD_LENGTH }) : error;
  };
}

// Label + input + optional description + error message, wired together for screen readers.
export function TextField({
  name,
  label,
  error,
  description,
  labelAction,
  type,
  ...inputProps
}: {
  name: string;
  label: string;
  error?: string;
  description?: React.ReactNode;
  /** Optional element shown at the end of the label row, e.g. a "Forgot password?" link. */
  labelAction?: React.ReactNode;
} & Omit<React.ComponentProps<typeof Input>, "name" | "id">) {
  // Unique per field, not derived from `name` alone: one page can hold several forms with a
  // "password" or "name" field (the account page does), and duplicate ids would point each
  // label at the wrong input.
  const id = `${useId()}-${name}`;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const errorText = useFieldErrorText()(error);
  const describedBy =
    [description ? descriptionId : null, errorText ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <Field data-invalid={error ? true : undefined}>
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {labelAction}
      </div>
      {/* Password fields get a button that shows what was typed (PasswordInput). */}
      {type === "password" ? (
        <PasswordInput
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      ) : (
        <Input
          id={id}
          name={name}
          type={type}
          {...(inputProps.autoComplete === "off" && NOT_FOR_PASSWORD_MANAGERS)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      )}
      {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      {errorText && <FieldError id={errorId}>{errorText}</FieldError>}
    </Field>
  );
}

// Label + textarea + optional description + error message, matching TextField's invalid state.
export function TextareaField({
  name,
  label,
  error,
  description,
  labelAction,
  ...textareaProps
}: {
  name: string;
  label: string;
  error?: string;
  description?: React.ReactNode;
  labelAction?: React.ReactNode;
} & Omit<React.ComponentProps<typeof Textarea>, "name" | "id">) {
  const id = `${useId()}-${name}`;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const errorText = useFieldErrorText()(error);
  const describedBy =
    [description ? descriptionId : null, errorText ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <Field data-invalid={error ? true : undefined}>
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {labelAction}
      </div>
      <Textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...textareaProps}
      />
      {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      {errorText && <FieldError id={errorId}>{errorText}</FieldError>}
    </Field>
  );
}
