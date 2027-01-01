"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { markRead } from "../mark-read";

/**
 * Marks every notification of the active organization as read, in the bell and on /notifications.
 * With none unread it stays in place, disabled, so keyboard focus isn't lost when it's used.
 */
export function MarkAllReadButton({
  unread,
  className,
  ...props
}: { unread: number } & Pick<
  React.ComponentProps<typeof Button>,
  "variant" | "size" | "className"
>) {
  const t = useTranslations("notifications");
  const tErrors = useTranslations("authErrors");
  const router = useRouter();
  const pathname = usePathname();
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const pending = sending || refreshing;

  async function markAll() {
    setSending(true);
    const error = await markRead({ all: true });
    setSending(false);
    if (error) toast.error(tErrors(error));
    // The page's list comes from the server, also when the bell above it is what was used.
    else if (pathname === "/notifications") startRefresh(() => router.refresh());
  }

  return (
    <Button
      {...props}
      type="button"
      disabled={pending || unread === 0}
      focusableWhenDisabled
      // Focusable, so it has no `disabled` attribute for the usual styles.
      className={cn("aria-disabled:pointer-events-none aria-disabled:opacity-50", className)}
      onClick={markAll}
    >
      {pending && <Spinner />}
      {t("markAllRead")}
    </Button>
  );
}
