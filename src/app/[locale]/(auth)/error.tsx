"use client";

import { ErrorPanel } from "@/components/error-panel";

// Keeps a failed sign-in or sign-up page under its header (the site's name and language).
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} />;
}
