"use client";

import { ErrorPanel } from "@/components/error-panel";

// Shown in place of a page that failed, inside the root layout; (app)/error.tsx keeps the app's
// sidebar. Errors in the root layout itself reach app/global-error.tsx.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} />;
}
