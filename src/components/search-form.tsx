import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * A plain URL-driven GET search form with a conditional Clear link. Keying the form by `query`
 * resets the input when navigating via the Clear link, and `scroll={false}` avoids jumping to the
 * top of the page.
 */
export function SearchForm({
  query,
  clearHref,
  placeholder,
  label,
  searchLabel,
  clearLabel,
  name = "q",
  action,
  hidden,
  submitVariant = "default",
  className,
}: {
  query: string;
  /** Destination of the Clear link shown while `query` is non-empty. */
  clearHref: string;
  placeholder: string;
  /** Accessible `aria-label` for the text input. */
  label: string;
  searchLabel: string;
  clearLabel: string;
  name?: string;
  /** Optional anchor (e.g. `"#directory"`) so submitting stays at the results section. */
  action?: string;
  /** Active filters kept across searches as hidden inputs (empty values are omitted). */
  hidden?: Record<string, string | undefined>;
  submitVariant?: "default" | "outline";
  className?: string;
}) {
  return (
    <form
      key={query}
      action={action}
      className={cn("flex w-full max-w-xl gap-2", className)}
      role="search"
    >
      {hidden &&
        Object.entries(hidden).map(([field, value]) =>
          value ? <input key={field} type="hidden" name={field} value={value} /> : null,
        )}
      <Input name={name} defaultValue={query} placeholder={placeholder} aria-label={label} />
      <Button type="submit" variant={submitVariant}>
        {searchLabel}
      </Button>
      {query && (
        <Link href={clearHref} scroll={false} className={buttonVariants({ variant: "ghost" })}>
          {clearLabel}
        </Link>
      )}
    </form>
  );
}
