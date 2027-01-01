"use client";

import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

/**
 * Short-lived messages at the top center of the screen for the result of an action that needs no
 * reading ("Saved", "Invitation sent"): they go away after a few seconds and have a close
 * button. Anything that must stay (an error next to its field, a payment still pending) is a
 * FormMessage where it happened. Mounted once, in the root layout; call `toast.success(text)`.
 * Only this file imports Sonner.
 */
export function Toaster() {
  const t = useTranslations("common");
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      // Top center: stays in the user's natural sightline after closing dialogs or editing rows,
      // clear of bottom-right table actions and floating widgets; on phones Sonner spans the top.
      position="top-center"
      richColors
      duration={4000}
      closeButton
      containerAriaLabel={t("toasts")}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <CircleAlertIcon className="size-4" />,
      }}
      toastOptions={{
        closeButtonAriaLabel: t("close"),
        style: { boxShadow: "var(--float-shadow)" },
      }}
      // Neutral tokens for plain `toast(...)` calls; typed tones use `richColors`.
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          fontFamily: "var(--font-sans)",
        } as React.CSSProperties
      }
    />
  );
}

export { toast };
