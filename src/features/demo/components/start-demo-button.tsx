"use client";

import { PlayIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

import { startDemo } from "../actions";

/** Starts the visitor's private sandbox and takes them to its dashboard. */
export function StartDemoButton() {
  const t = useTranslations("demo.start");
  const [state, action, pending] = useActionState(startDemo, { status: "idle" });

  return (
    <form action={action} className="grid justify-items-center gap-3">
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Spinner /> : <PlayIcon />}
        {pending ? t("pending") : t("button")}
      </Button>
      {state.status === "error" && <FormMessage tone="error">{state.message}</FormMessage>}
    </form>
  );
}
