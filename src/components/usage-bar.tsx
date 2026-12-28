import { cn } from "@/lib/utils";

/**
 * Thin bar for a finite plan quota (members, projects, storage, API/AI meters). Renders nothing
 * when `limit` is not finite or `<= 0` (for example, Unlimited plans). Shifts color at 80%
 * (`warning`) and 100% (`destructive`) so near-limit quotas stand out. Screen readers skip it, so
 * the numbers must stand beside it as text.
 */
export function UsageBar({
  used,
  limit,
  className,
}: {
  used: number;
  limit: number | null | undefined;
  className?: string;
}) {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) return null;
  // Rounded down, so the bar is full, and red, only once the limit is reached.
  const percent = Math.min(100, Math.floor((Math.max(0, used) / limit) * 100));
  const tone = percent >= 100 ? "bg-destructive" : percent >= 80 ? "bg-warning" : "bg-primary";

  return (
    <div
      aria-hidden
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", tone)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
