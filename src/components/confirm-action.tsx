"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

/**
 * A button that asks for confirmation before running a destructive action. With
 * `confirmText`, the user must type that text first (used for deleting an organization).
 * `fields` adds inputs to the dialog (e.g. a password); `onConfirm` receives them as FormData and
 * returns an error message to show, or null on success.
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
  onConfirm: (formData: FormData) => Promise<string | null>;
  fields?: React.ReactNode;
  size?: "default" | "sm";
  /** "outline" for an action that's hard to undo but harms no one else, such as leaving. */
  triggerVariant?: "destructive" | "outline";
}) {
  const t = useTranslations("confirm");
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const message = await onConfirm(new FormData(event.currentTarget));
    setPending(false);
    if (message) setError(message);
    else setOpen(false);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setTyped("");
          setError(null);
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
        <form onSubmit={confirm} className="grid gap-4">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          {fields}
          {confirmText && (
            <div className="grid gap-2">
              <Label htmlFor="confirm-text">
                {t.rich("typeToConfirm", {
                  text: confirmText,
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </Label>
              <Input
                id="confirm-text"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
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
