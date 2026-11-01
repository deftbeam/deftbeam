import { Skeleton } from "@/components/ui/skeleton";

/**
 * The placeholder a page shows while it reads the session and its data. Pages wrap their content
 * in `<Suspense fallback={<PageSkeleton />}>` so a navigation to them is instant: Next.js renders
 * this right away and streams the content in (docs/pitfalls.md, "Instant navigation").
 */
export function PageSkeleton() {
  return <Skeleton className="mx-auto h-32 w-full max-w-4xl" />;
}
