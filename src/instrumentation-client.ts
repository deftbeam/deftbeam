// Runs in the browser before the app becomes interactive.

import { NAVIGATION_START, type NavigationStart } from "@/lib/navigation-start";

// Zod checks once per page whether it may compile validators with `new Function`. The Content
// Security Policy refuses that (no 'unsafe-eval', docs/security.md), so the check failed quietly
// and every page load sent a CSP report. Zod validates the same without it.
//
// Zod keeps its settings on this global so that every copy of it shares them. Setting it here,
// instead of calling `config()` from "zod/v4/core", keeps zod out of the JavaScript of pages
// that never validate anything. src/__tests__/zod-jitless.test.ts checks zod still reads it.
const zodGlobal = globalThis as { __zod_globalConfig?: { jitless?: boolean } };
(zodGlobal.__zod_globalConfig ??= {}).jitless = true;

// Next.js calls this whenever it starts going to another page (a link, router.push(), back). The
// progress bar (src/components/navigation-progress.tsx) and links to a section of a page
// (src/components/scroll-to-hash.tsx) listen for it.
export function onRouterTransitionStart(url: string, type: NavigationStart["type"]) {
  const detail: NavigationStart = { url, type };
  window.dispatchEvent(new CustomEvent(NAVIGATION_START, { detail }));
}
