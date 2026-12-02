import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type FilterPillItem = {
  value: string;
  label: string;
  href: string;
  active: boolean;
};

/**
 * URL-driven pill filters (status, tier, plan). Links preserve scroll position and mark the active
 * choice with `aria-current="true"`.
 */
export function FilterPills({
  label,
  items,
  className,
}: {
  /** Accessible `aria-label` for the filter group. */
  label: string;
  items: FilterPillItem[];
  className?: string;
}) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-1", className)}
      role="group"
      aria-label={label}
    >
      {items.map((item) => (
        <Link
          key={item.value}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "true" : undefined}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            item.active
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
