import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { pageNumbers } from "@/lib/paging";
import { cn } from "@/lib/utils";

/**
 * Page navigation for long lists (src/lib/paging.ts). Links keep the page's other parameters
 * (search, tab, filters) and change only the page number; a single page shows nothing.
 *
 * - Pass `anchor="section-id"` so paging scrolls to the list container instead of jumping to y=0.
 * - Pass `compact` for a tight header pager (`1 / 6` + prev/next icons) paired with a full footer bar.
 */
export async function Pagination({
  pathname,
  page,
  pages,
  param = "page",
  params = {},
  anchor,
  compact = false,
}: {
  pathname: string;
  /** The search parameter holding the page number: one per list when a page has two. */
  param?: string;
  page: number;
  pages: number;
  /** The page's other search parameters, kept on each link. */
  params?: Record<string, string | undefined>;
  /** Element ID to scroll to on page change instead of bouncing to the top of the document. */
  anchor?: string;
  /** Compact header variant (prev/next icon buttons + count, without a duplicate <nav> landmark). */
  compact?: boolean;
}) {
  if (pages <= 1) return null;
  const t = await getTranslations("common.pagination");
  const href = (to: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (to > 1) query.set(param, String(to));
    const search = query.toString();
    const base = search ? `${pathname}?${search}` : pathname;
    return anchor ? `${base}#${anchor}` : base;
  };

  if (compact) {
    const iconBtn = buttonVariants({ variant: "outline", size: "icon-sm" });
    return (
      <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {page} / {pages}
        </span>
        {page > 1 ? (
          <Link href={href(page - 1)} className={iconBtn} aria-label={t("previous")} rel="prev">
            <ChevronLeftIcon className="size-4" aria-hidden />
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(iconBtn, "pointer-events-none opacity-40")}>
            <ChevronLeftIcon className="size-4" aria-hidden />
          </span>
        )}
        {page < pages ? (
          <Link href={href(page + 1)} className={iconBtn} aria-label={t("next")} rel="next">
            <ChevronRightIcon className="size-4" aria-hidden />
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(iconBtn, "pointer-events-none opacity-40")}>
            <ChevronRightIcon className="size-4" aria-hidden />
          </span>
        )}
      </div>
    );
  }

  const link = buttonVariants({ variant: "outline", size: "sm" });
  const items = pageNumbers(page, pages);

  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"
    >
      {page > 1 ? (
        <Link href={href(page - 1)} className={link} rel="prev">
          <ChevronLeftIcon aria-hidden />
          {t("previous")}
        </Link>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-1 sm:flex">
          {items.map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1.5 text-muted-foreground select-none"
                aria-hidden
              >
                …
              </span>
            ) : item === page ? (
              <span
                key={item}
                aria-current="page"
                className={cn(
                  buttonVariants({ variant: "default", size: "sm" }),
                  "pointer-events-none min-w-8 px-2 tabular-nums",
                )}
              >
                {item}
              </span>
            ) : (
              <Link
                key={item}
                href={href(item)}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "min-w-8 px-2 tabular-nums",
                )}
              >
                {item}
              </Link>
            ),
          )}
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {t("pageOf", { page, pages })}
        </span>
      </div>

      {page < pages ? (
        <Link href={href(page + 1)} className={link} rel="next">
          {t("next")}
          <ChevronRightIcon aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
