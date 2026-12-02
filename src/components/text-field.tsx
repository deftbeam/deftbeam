import { useTranslations } from "next-intl";
import { useId } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { MIN_PASSWORD_LENGTH } from "@/features/auth/schemas";

/**
 * Turns a field error into text: schemas and actions report keys of the "validation" messages,
 * and anything else (a message that's already translated) is shown as it is.
 */
export function useFieldErrorText() {
  const t = useTranslations("validation");
  return (error: string | undefined) =>
    error && (t.has(error) ? t(error, { min: MIN_PASSWORD_LENGTH }) : error);
}

// Label + input + error message, wired together for screen readers.
export function TextField({
  name,
  label,
  error,
  labelAction,
  ...inputProps
}: {
  name: string;
  label: string;
  error?: string;
  /** Optional element shown at the end of the label row, e.g. a "Forgot password?" link. */
  labelAction?: React.ReactNode;
} & Omit<React.ComponentProps<typeof Input>, "name" | "id">) {
  // Unique per field, not derived from `name` alone: one page can hold several forms with a
  // "password" or "name" field (the account page does), and duplicate ids would point each
  // label at the wrong input.
  const id = `${useId()}-${name}`;
  const errorId = `${id}-error`;
  const errorText = useFieldErrorText()(error);

  return (
    <Field data-invalid={error ? true : undefined}>
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {labelAction}
      </div>
      <Input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {errorText && <FieldError id={errorId}>{errorText}</FieldError>}
    </Field>
  );
}
