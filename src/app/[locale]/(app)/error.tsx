"use client";

import { ErrorPanel } from "@/components/error-panel";

// Keeps a failed page inside the sidebar layout, so the person can go elsewhere in the app.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} exit="dashboard" />;
}
