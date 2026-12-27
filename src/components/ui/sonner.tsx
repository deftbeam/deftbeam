"use client";

import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

/**
 * Short-lived messages at the bottom right of the screen for the result of an action that needs no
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
      // Bottom right: clear of the header, banners and menus, near the Save buttons on the right of
      // settings cards; on phones Sonner spans it along the bottom edge, near the thumb.
      position="bottom-right"
      duration={4000}
      closeButton
      containerAriaLabel={t("toasts")}
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" />,
        info: <InfoIcon className="size-4 text-info" />,
        warning: <TriangleAlertIcon className="size-4 text-warning" />,
        error: <CircleAlertIcon className="size-4 text-destructive" />,
      }}
      toastOptions={{ closeButtonAriaLabel: t("close") }}
      // The app's own colors and font: a card with a tinted edge for each tone.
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
