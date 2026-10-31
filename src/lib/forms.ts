import type { z } from "zod";

export type FieldErrors = Partial<Record<string, string>>;

/**
 * Validates form data and returns either the parsed values or one message per field. Schemas
 * use keys of the "validation" messages as their messages; `useFieldErrorText()` in
 * src/features/auth/components/text-field.tsx translates them.
 */
export function validate<T extends z.ZodType>(
  schema: T,
  formData: FormData,
): { data: z.infer<T>; errors?: undefined } | { data?: undefined; errors: FieldErrors } {
  const result = schema.safeParse(Object.fromEntries(formData));
  if (result.success) return { data: result.data };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0]);
    errors[field] ??= issue.message;
  }
  return { errors };
}
