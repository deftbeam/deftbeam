"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId } from "react";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/sonner";
import { site } from "@/config/site";

import { saveAnalyticsPreference, type AnalyticsPreferenceState } from "../actions";

export function AnalyticsPreferenceForm({ include }: { include: boolean }) {
  const t = useTranslations("analytics");
  const id = useId();
  const [state, formAction] = useActionState(saveAnalyticsPreference, {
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
        <Checkbox
          // Starts over when the saved choice changes, as the checkbox keeps state.
          key={String(include)}
          id={id}
          name="include"
          defaultChecked={include}
          className="mt-0.5"
        />
        <label htmlFor={id} className="grid cursor-pointer gap-1">
          <span>{t("include")}</span>
          <span className="text-muted-foreground">{t("includeHint", { product: site.name })}</span>
        </label>
      </div>
      <SubmitButton className="justify-self-start">{t("save")}</SubmitButton>
    </form>
  );
}
