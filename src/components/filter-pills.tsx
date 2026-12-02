import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * URL-driven pill filters (status, tier, plan): one link per option, the current `value` marked
 * with `aria-current="true"`. `href` gives each option's link, usually with `buildHref()` and the
 * page's other filters; links keep the scroll position.
 */
export function FilterPills<T extends string>({
  label,
  value,
  options,
  href,
  className,
}: {
  /** Accessible `aria-label` for the filter group. */
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  href: (value: T) => string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-1", className)}
      role="group"
      aria-label={label}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Link
            key={option.value}
            href={href(option.value)}
            scroll={false}
            aria-current={active ? "true" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}
