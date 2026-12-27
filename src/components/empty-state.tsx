import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Consistent empty state for lists and pages:
 * - `"compact"` (default): inline muted text inside cards, tables and filtered lists.
 * - `"dashed"`: centered empty-collection card with an optional icon, hint and action.
 */
export function EmptyState({
  title,
  description,
  icon,
  action,
  variant = "compact",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  variant?: "compact" | "dashed";
  className?: string;
}) {
  if (variant === "dashed") {
    return (
      <div
        className={cn(
          "grid justify-items-center gap-2 rounded-lg border border-dashed p-10 text-center wrap-anywhere",
          className,
        )}
      >
        {icon}
        <p className="font-medium">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        {action && <div className="pt-1">{action}</div>}
      </div>
    );
  }

  // A <div>, not a <p>: an action can be a form or a dialog trigger, which a paragraph can't hold.
  return (
    <div className={cn("text-sm wrap-anywhere text-muted-foreground", className)}>
      {title}
      {description && <> {description}</>}
      {action && <> {action}</>}
    </div>
  );
}
