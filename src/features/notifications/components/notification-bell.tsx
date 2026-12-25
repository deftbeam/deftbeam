"use client";

import { cn } from "cn";
import { BellIcon, SettingsIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  isNotificationType,
  notificationHref,
  type NotificationType,
} from "@/lib/notifications/types";

type Item = {
  id: string;
  type: string;
  data: Record<string, string>;
  readAt: string | null;
  createdAt: string;
};

async function fetchNotifications(): Promise<{ items: Item[]; unread: number }> {
  const response = await fetch("/api/notifications", { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** Marks notifications as read; returns what went wrong (a key of `authErrors`), or null. */
async function markRead(body: object) {
  try {
    const response = await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.ok ? null : "UNKNOWN_ERROR";
  } catch {
    return "NO_CONNECTION";
  }
}

// The bell in the top bar. It loads the active organization's notifications from
// /api/notifications on every page and once a minute while the tab is visible: no websocket
// server to run, and it works on every host. Read it inside <Suspense>: it reads the URL.
export function NotificationBell() {
  const t = useTranslations("notifications");
  const tErrors = useTranslations("authErrors");
  const format = useFormatter();
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<{ items: Item[]; unread: number } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    fetchNotifications().then(
      (result) => {
        setData(result);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    load();
  }, [load, pathname]);

  useEffect(() => {
    const whenVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(whenVisible, 60_000);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [load]);

  async function open(item: Item, href: string) {
    // It opens either way; one that couldn't be marked stays unread.
    if (!item.readAt) await markRead({ id: item.id });
    router.push(href);
    load();
  }

  async function markAllRead() {
    const error = await markRead({ all: true });
    if (error) toast.error(tErrors(error));
    else load();
  }

  const unread = data?.unread ?? 0;
  // A type removed from the code since the notification was stored isn't shown.
  const items = (data?.items ?? []).filter((item): item is Item & { type: NotificationType } =>
    isNotificationType(item.type),
  );
  const now = new Date();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={t("bell", { count: unread })}
          />
        }
      >
        <BellIcon />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-primary-foreground"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="px-2 py-1.5 text-sm font-medium">{t("title")}</div>
        {items.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            {failed ? t("loadFailed") : t("empty")}
          </p>
        )}
        {items.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onClick={() => open(item, notificationHref(item.type, item.data))}
            className="items-start gap-2"
          >
            <span
              aria-hidden
              className={cn("mt-1.5 size-2 shrink-0 rounded-full", !item.readAt && "bg-primary")}
            />
            <span className="grid gap-0.5">
              <span className={item.readAt ? "text-muted-foreground" : "font-medium"}>
                {t(`types.${item.type}.title`, item.data)}
              </span>
              <span className="text-xs text-muted-foreground">
                {format.relativeTime(new Date(item.createdAt), now)}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {unread > 0 && (
          <DropdownMenuItem closeOnClick={false} onClick={markAllRead}>
            {t("markAllRead")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => router.push("/account#notifications")}>
          <SettingsIcon />
          {t("settings")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
