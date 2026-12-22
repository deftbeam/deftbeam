import { useState } from "react";
import type { z } from "zod";

import { validate, type FieldErrors } from "@/lib/forms";

/**
 * The state and steps of a form sent from the browser (`onSubmit`, not a Server Action): clears
 * the last answer, checks the fields, sends, and always ends with the button usable again, on
 * success too, because Next.js keeps a page's state for back-navigation.
 *
 * `send` returns the text to show when it failed, and nothing when it worked. A thrown error shows
 * nothing, so catch what can fail: `authClient` returns a dropped connection as an error, a bare
 * `fetch()` throws it.
 */
export function useFormSubmit<T extends z.ZodType>(
  schema: T,
  send: (data: z.infer<T>, form: HTMLFormElement) => Promise<string | undefined>,
) {
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFieldErrors({});
    setError(undefined);

    const { data, errors } = validate(schema, new FormData(form));
    if (errors) return setFieldErrors(errors);

    setPending(true);
    try {
      setError(await send(data, form));
    } finally {
      setPending(false);
    }
  }

  return { onSubmit, pending, fieldErrors, error };
}
