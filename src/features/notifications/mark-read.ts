"use client";

import { useSyncExternalStore } from "react";

// What was marked read since this tab was loaded. The bell and /notifications can show the same
// notification, and Next.js keeps a page to come back to as it was, so neither can rely on what the
// server said when it was drawn. Switching organization or signing out reloads the tab, which
// empties this.
const readIds = new Set<string>();
/** When everything was last marked read, by the server's clock. */
let allReadAt = 0;
const listeners = new Set<() => void>();

/** Calls `listener` whenever something is marked read; returns how to stop. */
export function subscribeToReads(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether a notification was marked read in this tab, wherever that happened. */
export function useMarkedRead(id: string, createdAt: Date) {
  return useSyncExternalStore(
    subscribeToReads,
    () => readIds.has(id) || createdAt.getTime() <= allReadAt,
    () => false,
  );
}

/**
 * Marks one notification or all of them as read, from the browser; returns what went wrong (a key
 * of `authErrors`), or null.
 */
export async function markRead(body: { id: string } | { all: true }) {
  try {
    const response = await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Opening a notification leaves the page while this is still being sent.
      keepalive: true,
    });
    if (!response.ok) return "UNKNOWN_ERROR";
    if ("id" in body) readIds.add(body.id);
    else allReadAt = Date.parse((await response.json()).readAt);
  } catch {
    return "NO_CONNECTION";
  }
  for (const listener of listeners) listener();
  return null;
}
