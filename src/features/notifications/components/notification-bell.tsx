"use client";

import { BellIcon, SettingsIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { SegmentedControl } from "@/components/segmented-control";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Link, usePathname } from "@/i18n/navigation";
import type { NotificationType } from "@/lib/notifications/types";
import { buildHref } from "@/lib/url/search-params";

import { subscribeToReads } from "../mark-read";
import { MarkAllReadButton } from "./mark-all-read-button";
import { NotificationLink } from "./notification-link";

type Filter = "all" | "unread";

type Item = {
  id: string;
  type: NotificationType;
  data: Record<string, string>;
  readAt: string | null;
  createdAt: string;
};

/** `readOnly`: someone acts on the person's behalf, so nothing can be marked read. */
type Answer = { items: Item[]; unread: number; readOnly: boolean };

async function fetchNotifications(filter: Filter): Promise<Answer> {
  const response = await fetch(`/api/notifications${filter === "unread" ? "?unread=1" : ""}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// The bell in the top bar: the newest notifications at a glance, the rest on /notifications. It
// loads the active organization's notifications from /api/notifications on every page and once a
// minute while the tab is visible: no websocket server to run, and it works on every host. Read it
// inside <Suspense>: it reads the URL.
export function NotificationBell() {
  const t = useTranslations("notifications");
  const format = useFormatter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [data, setData] = useState<(Answer & { filter: Filter }) | null>(null);
  const [failed, setFailed] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  const lastRequest = useRef(0);

  const load = useCallback(() => {
    // Only the newest request counts: an older answer can arrive after it, from before something
    // was read or for the other filter.
    const request = ++lastRequest.current;
    fetchNotifications(filter).then(
      (result) => {
        if (request !== lastRequest.current) return;
        setData({ ...result, filter });
        setFailed(false);
      },
      () => {
        if (request === lastRequest.current) setFailed(true);
      },
    );
  }, [filter]);

  useEffect(() => {
    load();
  }, [load, pathname]);

  useEffect(() => {
    const whenVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(whenVisible, 60_000);
    document.addEventListener("visibilitychange", whenVisible);
    const unsubscribe = subscribeToReads(load);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
      unsubscribe();
    };
  }, [load]);

  const unread = data?.unread ?? 0;
  // Right after switching, the list is still the other filter's: what of it fits is shown until the
  // answer comes, but it can't say that there's nothing, or stand in for a list that didn't load.
  const loaded = data?.filter === filter;
  const items =
    failed && !loaded ? [] : (data?.items ?? []).filter((item) => filter === "all" || !item.readAt);
  const now = new Date();
  const close = () => setOpen(false);

  // Opening the bell tries again, so an earlier failure isn't what it shows until the next minute.
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) return;
    setFailed(false);
    load();
  }

  // What failed to load was the other filter's list.
  function changeFilter(next: Filter) {
    setFilter(next);
    setFailed(false);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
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
      </PopoverTrigger>
      {/* Focus starts on the popup, not on its first button: a second Enter would mark all read. */}
      <PopoverContent ref={popup} initialFocus={popup} align="end" className="w-96">
        <div className="grid gap-2 border-b p-3">
          <div className="flex items-center justify-between gap-2">
            <PopoverTitle>{t("title")}</PopoverTitle>
            {!data?.readOnly && <MarkAllReadButton unread={unread} variant="ghost" size="xs" />}
          </div>
          <SegmentedControl
            label={t("filter.label")}
            value={filter}
            options={[
              { value: "all", label: t("filter.all") },
              { value: "unread", label: t("unread") },
            ]}
            onValueChange={changeFilter}
            className="w-fit"
          />
        </div>
        <div className="max-h-96 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
          {failed && (
            <p className="px-2 py-3 text-sm text-muted-foreground" role="status">
              {t("loadFailed")}
            </p>
          )}
          {loaded && !failed && items.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted-foreground">{t("empty")}</p>
          )}
          {items.length > 0 && (
            <ul aria-label={t("title")}>
              {items.map(({ id, type, data, readAt, createdAt }) => (
                <li key={id}>
                  <NotificationLink
                    notification={{
                      id,
                      type,
                      data,
                      readAt: readAt ? new Date(readAt) : null,
                      createdAt: new Date(createdAt),
                    }}
                    time={format.relativeTime(new Date(createdAt), now)}
                    onOpen={close}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t p-2">
          <Link
            href={buildHref("/notifications", {
              status: filter === "unread" ? "unread" : undefined,
            })}
            onClick={close}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "font-medium text-primary hover:bg-primary/10 hover:text-primary",
            })}
          >
            {t("viewAll")}
          </Link>
          <Link
            href="/account#notifications"
            onClick={close}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <SettingsIcon aria-hidden />
            {t("settings")}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
