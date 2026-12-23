"use client";

import { useEffect, useState } from "react";

import { NAVIGATION_START } from "@/lib/navigation-start";
import { cn } from "@/lib/utils";

/** Most pages are prefetched and open sooner than this; a bar would only flicker. */
const SHOW_AFTER_MS = 150;

/**
 * A thin bar along the top while the next page loads, so a click on a slow connection visibly did
 * something. In the root layout, once, for every page change the router makes.
 *
 * It asks the router, not the address, when a page change is over: a redirect back to the same page
 * never changes the address. Reading the search parameters here would also stop public pages from
 * being prerendered (docs/pitfalls.md).
 */
export function NavigationProgress() {
  // Page changes are numbered. `arrived` is the last one that finished, `shown` the last one that
  // took long enough for the bar.
  const [arrived, setArrived] = useState(0);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const next = arrived + 1;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onStart = () => {
      clearTimeout(timer);
      // Next.js calls this inside the page change's own transition, so React holds this update back
      // until the next page is ready to show.
      setArrived(next);
      // A timer is outside that transition, so this one shows at once.
      timer = setTimeout(() => setShown(next), SHOW_AFTER_MS);
    };
    window.addEventListener(NAVIGATION_START, onStart);
    return () => {
      window.removeEventListener(NAVIGATION_START, onStart);
      clearTimeout(timer);
    };
  }, [arrived]);

  // Nothing yet, or the last page change was quick.
  if (shown === 0 || shown < arrived) return null;
  const loading = shown > arrived;
  return (
    <div
      // Decorative: Next.js announces the new page to screen readers itself.
      aria-hidden="true"
      data-slot="navigation-progress"
      data-state={loading ? "loading" : "done"}
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] origin-left bg-primary print:hidden",
        loading
          ? "animate-navigation-progress motion-reduce:animate-none"
          : "animate-navigation-done",
      )}
    />
  );
}
