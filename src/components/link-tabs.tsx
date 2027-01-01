import { getFormatter } from "next-intl/server";
import type { ComponentType } from "react";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Tabs that switch between a page's lists, one link each, so the open tab is in the URL (`?tab=`).
 * They stand in one raised track, so they read as a choice at first sight, and the open one is a
 * light card in it. Links in a `<nav>` with `aria-current`, not `role="tab"`, which promises arrow
 * keys. The scroll position is kept; on a narrow phone the row scrolls by itself.
 */
export async function LinkTabs<T extends string>({
  label,
  value,
  tabs,
  className,
}: {
  /** Accessible name of the group, such as "Members and invitations". */
  label: string;
  value: T;
  tabs: readonly {
    value: T;
    label: string;
    href: string;
    /** How many the list holds; with a search, how many match. */
    count?: number;
    icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }[];
  className?: string;
}) {
  const format = await getFormatter();
  return (
    <nav
      aria-label={label}
      className={cn(
        "flex w-fit max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-xl border bg-muted p-1",
        className,
      )}
    >
      {tabs.map(({ value: tab, label: text, href, count, icon: Icon }) => {
        const active = tab === value;
        return (
          <Link
            key={tab}
            href={href}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              // The ring is inset: the row clips what stands out of it when it scrolls.
              "inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground",
            )}
          >
            {Icon && <Icon className={cn("size-4", active && "text-primary")} aria-hidden />}
            {text}{" "}
            {count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs tabular-nums",
                  active ? "bg-primary/10 text-primary" : "bg-background/70",
                )}
              >
                {format.number(count)}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
