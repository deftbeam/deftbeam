"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId } from "react";

import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

import { saveAnalyticsPreference, type AnalyticsPreferenceState } from "../actions";

export function AnalyticsPreferenceForm({ include }: { include: boolean }) {
  const t = useTranslations("analytics");
  const id = useId();
  const [state, formAction, pending] = useActionState(saveAnalyticsPreference, {
    status: "idle",
  } as AnalyticsPreferenceState);

  // Each save that comes back saved says so briefly (a new state object every time).
  useEffect(() => {
    if (state.status === "saved") toast.success(t("saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid gap-4">
      {state.status === "error" && <FormMessage tone="error">{t("failed")}</FormMessage>}
      <div className="flex items-start gap-3 text-sm">
        <input
          id={id}
          type="checkbox"
          name="include"
          defaultChecked={include}
          className="mt-0.5 size-4 accent-primary"
        />
        <label htmlFor={id} className="grid gap-1">
          <span>{t("include")}</span>
          <span className="text-muted-foreground">{t("includeHint")}</span>
        </label>
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Spinner />}
        {t("save")}
      </Button>
    </form>
  );
}
