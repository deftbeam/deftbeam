"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";

import { unsubscribeWithToken } from "../actions";

// The page an email's "Unsubscribe" link opens. It asks first instead of unsubscribing on load,
// because link scanners open every URL in an email.
export function UnsubscribeForm({ token, typeLabel }: { token: string; typeLabel: string }) {
  const t = useTranslations("notifications.unsubscribe");
  const [result, setResult] = useState<"done" | "invalid" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();

  if (result === "done") return <FormMessage tone="success">{t("done")}</FormMessage>;
  if (result === "invalid") return <FormMessage tone="error">{t("invalid")}</FormMessage>;

  return (
    <div className="grid gap-4">
      {result === "failed" && <FormMessage tone="error">{t("failed")}</FormMessage>}
      <p className="font-medium">{t("confirm", { type: typeLabel })}</p>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      <Button
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await unsubscribeWithToken(token)))}
      >
        {pending && <Spinner />}
        {t("submit")}
      </Button>
    </div>
  );
}
