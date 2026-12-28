import { cn } from "@/lib/utils";

/**
 * Thin progress bar for a finite plan quota (members, projects, storage, API/AI meters).
 * Renders nothing when `limit` is not finite or `<= 0` (for example, Unlimited plans).
 * Shifts color at 80% (`warning`) and 100% (`destructive`) so near-limit quotas stand out.
 */
export function UsageBar({
  used,
  limit,
  label,
  className,
}: {
  used: number;
  limit: number | null | undefined;
  label: string;
  className?: string;
}) {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) return null;
  const safeUsed = Math.max(0, used);
  // Rounded down, so the bar is full, and red, only once the limit is reached.
  const percent = Math.min(100, Math.floor((safeUsed / limit) * 100));
  const tone = percent >= 100 ? "bg-destructive" : percent >= 80 ? "bg-warning" : "bg-primary";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.min(safeUsed, limit)}
      aria-valuemin={0}
      aria-valuemax={limit}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", tone)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
