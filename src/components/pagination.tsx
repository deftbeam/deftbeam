import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * "Previous · Page 2 of 7 · Next" under a long list (src/lib/paging.ts). Links keep the page's
 * other parameters (a search, say) and change only the page number; a single page shows nothing.
 */
export async function Pagination({
  pathname,
  page,
  pages,
  param = "page",
  params = {},
}: {
  pathname: string;
  /** The search parameter holding the page number: one per list when a page has two. */
  param?: string;
  page: number;
  pages: number;
  /** The page's other search parameters, kept on each link. */
  params?: Record<string, string | undefined>;
}) {
  if (pages <= 1) return null;
  const t = await getTranslations("common.pagination");
  const href = (to: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (to > 1) query.set(param, String(to));
    const search = query.toString();
    return search ? `${pathname}?${search}` : pathname;
  };
  const link = buttonVariants({ variant: "outline", size: "sm" });
  return (
    <nav aria-label={t("label")} className="flex items-center justify-between gap-2 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className={link} rel="prev">
          <ChevronLeftIcon />
          {t("previous")}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">{t("pageOf", { page, pages })}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={link} rel="next">
          {t("next")}
          <ChevronRightIcon />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
