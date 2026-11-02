"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import { navigateWithFullReload } from "@/lib/navigation";

import type { SwitchState } from "../actions";

/**
 * Signs the visitor in as another account of their sandbox (an invitee, or back to the owner),
 * then loads the next page in full, so no page kept for back-navigation shows the old account.
 */
export function SwitchAccountButton({
  action,
  label,
  variant = "default",
  size = "default",
}: {
  action: () => Promise<SwitchState>;
  label: string;
  variant?: "default" | "secondary" | "outline";
  size?: "default" | "sm";
}) {
  const t = useTranslations("demo.inbox");
  const [state, run, pending] = useActionState(action, { status: "idle" });

  useEffect(() => {
    if (state.status === "switched") navigateWithFullReload(state.href);
  }, [state]);

  const busy = pending || state.status === "switched";
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <Button type="submit" variant={variant} size={size} disabled={busy}>
        {busy && <Spinner />}
        {busy ? t("switching") : label}
      </Button>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
    </form>
  );
}
