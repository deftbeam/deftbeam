"use client";

import { createContext, useContext, useLayoutEffect } from "react";

/**
 * How a form tells the `Dialog` around it that it's being sent, so the dialog stays open until the
 * answer is in. In a file of its own: `SubmitButton` is on pages that have no dialog to download.
 */
export const DialogSendingContext = createContext<((sending: boolean) => void) | null>(null);

/** Keeps the dialog around this component open while `sending`; does nothing outside one. */
export function useKeepDialogOpen(sending: boolean) {
  const setSending = useContext(DialogSendingContext);
  useLayoutEffect(() => {
    if (!setSending || !sending) return;
    setSending(true);
    return () => setSending(false);
  }, [setSending, sending]);
}
