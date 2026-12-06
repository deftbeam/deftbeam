"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";
import { browserErrorListeners } from "@/lib/errors/browser-listeners";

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

/**
 * What an error page shows: what happened, a way to try again, a way out, and the error's
 * reference. `exit` is where the way out leads: the dashboard inside the signed-in areas, the
 * home page elsewhere. It's a full page load, so nothing of the failed page's state comes along;
 * trying again only helps with a passing failure.
 */
export function ErrorPanel({
  error,
  retry,
  exit = "home",
}: {
  error: unknown;
  retry: () => void;
  exit?: "home" | "dashboard";
}) {
  const t = useTranslations("errorPage");
  const locale = useLocale() as Locale;
  useReportedError(error);
  const digest = digestOf(error);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-sm text-muted-foreground">{t("body")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>{t("retry")}</Button>
        <a
          href={localizedPath(exit === "home" ? "/" : "/dashboard", locale)}
          className={buttonVariants({ variant: "outline" })}
        >
          {t(exit)}
        </a>
      </div>
      {digest && (
        <p className="font-mono text-xs text-muted-foreground">{t("reference", { digest })}</p>
      )}
    </div>
  );
}
