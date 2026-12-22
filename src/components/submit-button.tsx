"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Form submit button that disables itself with a spinner while the form is being sent, preventing
 * accidental double submissions. It knows by itself when its form's Server Action runs; a form
 * sent from `onSubmit` says so with `pending`.
 */
export function SubmitButton({
  children,
  disabled,
  pending: sending = false,
  ...props
}: React.ComponentProps<typeof Button> & { pending?: boolean }) {
  const { pending: actionRunning } = useFormStatus();
  const pending = sending || actionRunning;
  return (
    <Button type="submit" disabled={Boolean(disabled) || pending} {...props}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}
