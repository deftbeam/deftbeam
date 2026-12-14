import { Skeleton } from "@/components/ui/skeleton";

/**
 * The placeholder a page shows while it reads the session and its data. Pages wrap their content
 * in `<Suspense fallback={<PageSkeleton />}>` so a navigation to them is instant: Next.js renders
 * this right away and streams the content in (docs/pitfalls.md, "Instant navigation").
 *
 * Shaped like a page (a title, a line of description, a card of rows) so the wait reads as the
 * page arriving, not as an empty screen; one lone block looked like a page that failed to load.
 */
export function PageSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6" aria-hidden="true">
      <div className="grid gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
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
