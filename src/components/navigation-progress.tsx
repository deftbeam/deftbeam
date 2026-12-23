"use client";

import { useLayoutEffect, useState } from "react";

import { NAVIGATION_START } from "@/lib/navigation-start";
import { cn } from "@/lib/utils";

/** Most pages are prefetched and open sooner than this; a bar would only flicker. */
const SHOW_AFTER_MS = 150;
/** Some page changes never end: the address is a download, or the visitor pressed Stop. */
const GIVE_UP_AFTER_MS = 30_000;

/**
 * A thin bar along the top while the next page loads, so a click on a slow connection visibly did
 * something. In the root layout, once, for links, `router.push()` and back or forward. A redirect at
 * the end of a Server Action doesn't show it: the form's button shows its own spinner.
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

  // A layout effect, so the timers stop as the next page appears: a moment later, and one could
  // still show the bar on it.
  useLayoutEffect(() => {
    const next = arrived + 1;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const hide = () => {
      timers.forEach(clearTimeout);
      setShown(0);
    };
    const onStart = () => {
      timers.forEach(clearTimeout);
      // Next.js calls this inside the page change's own transition, so React holds this update back
      // until the next page is ready to show.
      setArrived(next);
      // Timers are outside that transition, so these show at once.
      timers = [
        setTimeout(() => setShown(next), SHOW_AFTER_MS),
        setTimeout(hide, GIVE_UP_AFTER_MS),
      ];
    };
    // Back to a page the browser kept as it was left, with its bar.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) hide();
    };
    window.addEventListener(NAVIGATION_START, onStart);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener(NAVIGATION_START, onStart);
      window.removeEventListener("pageshow", onPageShow);
      timers.forEach(clearTimeout);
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
        // High contrast mode would paint it in the page's own color.
        "forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none",
        loading
          ? "animate-navigation-progress motion-reduce:animate-none"
          : "animate-navigation-done",
      )}
    />
  );
}
