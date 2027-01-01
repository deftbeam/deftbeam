import { ArrowLeftIcon } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Standard top header for app, setup and admin pages: optional back link, an `h1` title,
 * optional description or status lines, and optional right-aligned action(s) that wrap cleanly
 * on narrow screens (docs/design.md).
 */
export function PageHeader({
  title,
  description,
  backHref,
  backLabel,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2", className)}>
      {backHref && backLabel && (
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" aria-hidden /> {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {/* A name can be one long word: it wraps instead of widening the page. */}
          <h1 className="font-heading text-2xl font-semibold wrap-anywhere">{title}</h1>
          {description &&
            (typeof description === "string" ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : (
              description
            ))}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
