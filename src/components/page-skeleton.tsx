import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface PageSkeletonProps {
  /** Overrides the container width or spacing (defaults to `max-w-[1600px]`). */
  className?: string;
  /** Set to `false` inside layouts that already render the page heading (such as `/settings/*`). */
  showHeader?: boolean;
}

/**
 * The placeholder a page shows while it reads the session and its data. Pages wrap their content
 * in `<Suspense fallback={<PageSkeleton />}>` so a navigation to them is instant: Next.js renders
 * this right away and streams the content in (docs/pitfalls.md, "Instant navigation").
 *
 * Shaped like a page (a title, a line of description, a card of rows) so the wait reads as the
 * page arriving, not as an empty screen; one lone block looked like a page that failed to load.
 */
export function PageSkeleton({ className, showHeader = true }: PageSkeletonProps = {}) {
  return (
    <div className={cn("mx-auto grid w-full max-w-[1600px] gap-6", className)} aria-hidden="true">
      {showHeader && (
        <div className="grid gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-md" />
        </div>
      )}
      <div className="grid gap-4 rounded-xl border bg-card p-6 shadow-card">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <div className="grid gap-4 rounded-xl border bg-card p-6 shadow-card">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}
