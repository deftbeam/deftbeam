import { useTranslations } from "next-intl";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { NOT_FOR_PASSWORD_MANAGERS } from "@/lib/password-managers";
import { buildHref, type HrefParams } from "@/lib/url/search-params";
import { cn } from "@/lib/utils";

/**
 * A plain URL-driven GET search form. `params` are the page's other active filters: they ride
 * along as hidden inputs, and the Clear link (shown while there's a query) keeps them and drops
 * only the search. Keying the form by `query` resets the input after Clear, and `anchor` keeps
 * the browser at the results when the form is sent or cleared.
 */
export function SearchForm({
  pathname,
  query,
  params = {},
  anchor,
  name = "q",
  placeholder,
  label,
  searchLabel,
  clearLabel,
  submitVariant = "default",
  className,
}: {
  /** The page the search belongs to, without its language prefix (`/admin`). */
  pathname: string;
  query: string;
  /** Active filters kept across searches (empty values are left out); never the page number. */
  params?: HrefParams;
  /** The results' element id (`"directory"`). */
  anchor?: string;
  name?: string;
  placeholder: string;
  /** Accessible `aria-label` for the text input. */
  label: string;
  /** The submit button's text; "Search" by default. */
  searchLabel?: string;
  /** The Clear link's text; "Clear" by default. */
  clearLabel?: string;
  submitVariant?: "default" | "outline";
  className?: string;
}) {
  const t = useTranslations("common.search");
  const hash = anchor?.replace(/^#/, "");
  return (
    <form
      key={query}
      action={hash ? `#${hash}` : undefined}
      className={cn("flex w-full max-w-xl gap-2", className)}
      role="search"
    >
      {Object.entries(params).map(([field, value]) =>
        value === undefined || value === null || value === "" ? null : (
          <input key={field} type="hidden" name={field} value={String(value)} />
        ),
      )}
      <Input
        name={name}
        defaultValue={query}
        placeholder={placeholder}
        aria-label={label}
        {...NOT_FOR_PASSWORD_MANAGERS}
      />
      <Button type="submit" variant={submitVariant}>
        {searchLabel ?? t("search")}
      </Button>
      {query && (
        <Link
          href={buildHref(pathname, params, hash)}
          scroll={false}
          className={buttonVariants({ variant: "ghost" })}
        >
          {clearLabel ?? t("clear")}
        </Link>
      )}
    </form>
  );
}
