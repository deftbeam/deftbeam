import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-primary",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const;

export type UsageTone = keyof typeof TONES;

/**
 * The color for `used` of `limit`: amber from 80% up to and including the limit, red only above it.
 * A full plan is what the customer paid for, not a fault, so it isn't red; above the limit
 * (after a downgrade, say) something has to change.
 */
export function usageTone(used: number, limit: number): UsageTone {
  if (used > limit) return "danger";
  return used >= limit * 0.8 ? "warning" : "neutral";
}

/**
 * Thin bar for a finite plan quota (members, projects, storage, API/AI meters). Renders nothing
 * when `limit` is not finite or `<= 0` (for example, Unlimited plans). `tone` replaces the color
 * usageTone() gives, where the numbers alone don't say how things stand. Screen readers skip the
 * bar, so the numbers must stand beside it as text.
 */
export function UsageBar({
  used,
  limit,
  tone,
  className,
}: {
  used: number;
  limit: number | null | undefined;
  tone?: UsageTone;
  className?: string;
}) {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) return null;
  // Rounded down, so the bar is full only once the limit is reached.
  const percent = Math.min(100, Math.floor((Math.max(0, used) / limit) * 100));

  return (
    <div
      aria-hidden
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", TONES[tone ?? usageTone(used, limit)])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
