"use client";

import { ErrorPanel } from "@/components/error-panel";

// Shown in place of a page that failed, inside the root layout; the (app), (setup) and
// (marketing) boundaries keep their own layouts. Errors in the root layout itself reach
// app/global-error.tsx. The groups' layouts have their own <main>; here there's none above.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorPanel error={error} retry={retry} />
    </main>
  );
}
