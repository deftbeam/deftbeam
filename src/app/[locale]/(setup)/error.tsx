"use client";

import { ErrorPanel } from "@/components/error-panel";

// Keeps a failed account or organization page under its header, whose menu still signs out and
// leads to the account and organizations; without it the page above takes the whole screen.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} exit="dashboard" />;
}
