"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { browserErrorListeners } from "@/lib/browser-error-listeners";

/** Tells the listeners (error reporting) about an error an error page caught, once. */
export function useReportedError(error: unknown) {
  useEffect(() => {
    for (const listener of browserErrorListeners) listener(error);
  }, [error]);
}

/** A digest identifies a server error in the server's log and the error report. */
export function digestOf(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}

/** What an error page shows: what happened, a way to try again, and the error's reference. */
export function ErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("errorPage");
  useReportedError(error);
  const digest = digestOf(error);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-sm text-muted-foreground">{t("body")}</p>
      <Button onClick={() => retry()}>{t("retry")}</Button>
      {digest && (
        <p className="font-mono text-xs text-muted-foreground">{t("reference", { digest })}</p>
      )}
    </main>
  );
}
