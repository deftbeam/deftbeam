"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useId, useState } from "react";

import { FormMessage } from "@/components/form-message";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export type ConfirmActionResult =
  | string
  | null
  | {
      message?: string;
      fieldErrors?: Record<string, string>;
    };

/**
 * A button that asks for confirmation before running a destructive action. With
 * `confirmText`, the user must type that text first (used for deleting an organization).
 * `fields` adds inputs to the dialog (e.g. a password or reason); pass a render function
 * `(fieldErrors) => ...` when fields show inline validation errors. `onConfirm` receives the
 * submitted FormData and returns null on success, a form-level error string, or
 * `{ message, fieldErrors }`.
 */
export function ConfirmAction({
  triggerLabel,
  triggerAriaLabel,
  title,
  description,
  confirmLabel,
  confirmText,
  onConfirm,
  fields,
  size = "default",
  triggerVariant = "destructive",
}: {
  triggerLabel: string;
  /** A fuller name for the trigger when its label alone is ambiguous in a list of rows. */
  triggerAriaLabel?: string;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmText?: string;
  onConfirm: (formData: FormData) => Promise<ConfirmActionResult>;
  fields?: React.ReactNode | ((fieldErrors: Record<string, string>) => React.ReactNode);
  size?: "default" | "sm";
  /** "outline" for an action that's hard to undo but harms no one else, such as leaving. */
  triggerVariant?: "destructive" | "outline";
}) {
  const t = useTranslations("confirm");
  const tErrors = useTranslations("authErrors");
  const confirmInputId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    let result: ConfirmActionResult;
    try {
      result = await onConfirm(new FormData(event.currentTarget));
    } catch (thrown) {
      // A redirect (the session ended) travels as an error: Next.js has to get it back.
      unstable_rethrow(thrown);
      // A Server Action that got no answer throws `fetch`'s TypeError; one that failed on the
      // server, an error the server has reported.
      result = tErrors(thrown instanceof TypeError ? "NO_CONNECTION" : "UNKNOWN_ERROR");
    } finally {
      setPending(false);
    }
    if (typeof result === "string") {
      setError(result);
    } else if (
      result &&
      (result.message || (result.fieldErrors && Object.keys(result.fieldErrors).length > 0))
    ) {
      setError(result.message ?? null);
      setFieldErrors(result.fieldErrors ?? {});
    } else {
      setOpen(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next, details) => {
        // Escape can't cancel what's already on its way: the answer shows here.
        if (pending) return details.cancel();
        setOpen(next);
        if (!next) {
          setTyped("");
          setError(null);
          setFieldErrors({});
        }
      }}
    >
      <AlertDialogTrigger
        render={<Button variant={triggerVariant} size={size} aria-label={triggerAriaLabel} />}
      >
        {triggerLabel}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <form onSubmit={confirm} noValidate className="grid gap-4">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          {typeof fields === "function" ? fields(fieldErrors) : fields}
          {confirmText && (
            <Field>
              <FieldLabel htmlFor={confirmInputId}>
                {t.rich("typeToConfirm", {
                  text: confirmText,
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </FieldLabel>
              <Input
                id={confirmInputId}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
              />
            </Field>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              type="submit"
              variant="destructive"
              disabled={pending || (confirmText !== undefined && typed !== confirmText)}
            >
              {pending && <Spinner />}
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
