"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Form submit button that disables itself with a spinner while its enclosing Server Action runs,
 * preventing accidental double submissions.
 */
export function SubmitButton({
  children,
  disabled,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={Boolean(disabled) || pending} {...props}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}
