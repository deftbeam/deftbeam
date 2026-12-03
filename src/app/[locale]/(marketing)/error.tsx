"use client";

import { ErrorPanel } from "@/components/error-panel";

// Keeps a failed public page inside the site's header and footer.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} />;
}
