"use client";

import { useEffect } from "react";

import { usePathname } from "@/i18n/navigation";

// Tells the app's own /api/analytics about each page shown, including client-side navigations.
// It renders nothing and stores nothing; browsers that ask not to be tracked send nothing.
export function PageViews() {
  // Re-runs on every navigation; the path itself is read from the address bar, with the
  // language prefix that usePathname() leaves out.
  const pathname = usePathname();

  useEffect(() => {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.globalPrivacyControl || nav.doNotTrack === "1") return;
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: window.location.pathname, referrer: document.referrer }),
      keepalive: true,
    }).catch(() => {
      // Counting a page view is never worth an error in the visitor's console.
    });
  }, [pathname]);

  return null;
}
