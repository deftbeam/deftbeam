"use client";

import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { notificationHref, type NotificationType } from "@/lib/notifications/types";
import { cn } from "@/lib/utils";

import { markRead, useMarkedRead } from "../mark-read";

/**
 * One notification, in the bell and on /notifications: a link to the page it's about, which marks
 * it read. A real link, so it opens in a new tab like any other.
 */
export function NotificationLink({
  notification: { id, type, data, readAt, createdAt },
  time,
  wide = false,
  onOpen,
}: {
  notification: {
    id: string;
    type: NotificationType;
    data: Record<string, string>;
    readAt: Date | null;
    createdAt: Date;
  };
  /** When it happened, formatted by the caller: the server and the browser disagree on "now". */
  time: string;
  /** Puts the time at the right edge where there's room, instead of under the text. */
  wide?: boolean;
  onOpen?: () => void;
}) {
  const t = useTranslations("notifications");
  const markedRead = useMarkedRead(id, createdAt);
  const read = readAt !== null || markedRead;

  function open() {
    onOpen?.();
    // It opens either way; one that couldn't be marked stays unread.
    if (!read) void markRead({ id });
  }

  return (
    <Link
      href={notificationHref(type, data)}
      onClick={open}
      className="flex items-start gap-2 rounded-md px-2 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <span
        aria-hidden
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", !read && "bg-primary")}
      />
      <span
        className={cn(
          "grid min-w-0 flex-1 gap-0.5",
          wide && "sm:flex sm:items-baseline sm:justify-between sm:gap-4",
        )}
      >
        <span className={cn("wrap-anywhere", read ? "text-muted-foreground" : "font-medium")}>
          {!read && <span className="sr-only">{t("unreadPrefix")} </span>}
          {t(`types.${type}.title`, data)}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{time}</span>
      </span>
    </Link>
  );
}
