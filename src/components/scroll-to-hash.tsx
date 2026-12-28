"use client";

import { useEffect, useState } from "react";

import { NAVIGATION_START, type NavigationStart } from "@/lib/navigation-start";

/** A page that takes longer than this has most likely failed, or has no such section. */
const GIVE_UP_AFTER_MS = 10_000;

/**
 * Takes a link to a section of a page (`/account#notifications`) to that section. In the root
 * layout, once, for every page. Next.js (for a link in the app) and the browser (for an address
 * opened directly) look for the section only once, and a page that reads the session still shows its
 * placeholder then: the section isn't there yet, and the page stayed at the top (docs/pitfalls.md).
 * Reloads, back and forward are the browser's own work.
 */
export function ScrollToHash() {
  // An object, not the bare id, so following the same link again counts as a change.
  const [target, setTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    // Next.js sends this inside the page change's own transition, so React holds the update back
    // until the next page shows: the section is never looked for on the page being left.
    const onStart = (event: Event) => {
      const { url, type } = (event as CustomEvent<NavigationStart>).detail;
      const id = type === "traverse" ? "" : sectionId(url);
      setTarget(id ? { id } : null);
    };
    window.addEventListener(NAVIGATION_START, onStart);
    return () => window.removeEventListener(NAVIGATION_START, onStart);
  }, []);

  useEffect(() => (target ? goToSection(target.id) : undefined), [target]);

  // The page the browser itself opened, unless it's already at the section or the person has moved.
  useEffect(() => {
    const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const id = sectionId(window.location.href);
    if (id && load?.type === "navigate" && window.scrollY === 0) return goToSection(id);
  }, []);

  return null;
}

/** Waits for the section to show, then scrolls to it. Returns what stops the wait. */
function goToSection(id: string) {
  const started = performance.now();
  let frame = 0;
  const look = () => {
    // Only on the page the link names: a redirect (to sign in, say) or Back may have led elsewhere.
    const section = sectionId(window.location.href) === id && visibleSection(id);
    if (section) section.scrollIntoView();
    else if (performance.now() - started < GIVE_UP_AFTER_MS) frame = requestAnimationFrame(look);
  };
  look();
  // Someone who is already reading isn't moved.
  const inputs = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
  const stop = () => {
    cancelAnimationFrame(frame);
    inputs.forEach((type) => window.removeEventListener(type, stop));
  };
  inputs.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  return stop;
}

function sectionId(url: string) {
  const hash = new URL(url, window.location.href).hash.slice(1);
  try {
    return decodeURIComponent(hash);
  } catch {
    // Not valid percent-encoding: browsers then compare it as it is.
    return hash;
  }
}

/** Pages visited earlier stay in the document, hidden, and may have a section with the same id. */
function visibleSection(id: string) {
  return [...document.querySelectorAll(`[id="${CSS.escape(id)}"]`)].find(
    (element) => element.getClientRects().length > 0,
  );
}
