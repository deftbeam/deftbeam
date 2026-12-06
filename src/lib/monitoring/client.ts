// Browser side of error reporting: an error page's error goes to /api/errors, which reports it
// with the visitor's user and organization. Listed in lib/errors/browser-listeners.ts.

/** The longest stack sent; the route refuses larger reports. */
const MAX_STACK = 8_000;

// Errors sent already: React runs effects twice in development, and two error pages can show
// the same error.
const sent = new WeakSet<object>();

export function reportBrowserError(error: unknown) {
  // A server error reaches the page as a digest only; the server reported it already.
  if (error instanceof Error && "digest" in error && error.digest) return;
  if (typeof error === "object" && error !== null) {
    if (sent.has(error)) return;
    sent.add(error);
  }
  const isError = error instanceof Error;
  const body = JSON.stringify({
    name: isError ? error.name : "Error",
    message: (isError ? error.message : String(error)).slice(0, 2_000),
    stack: isError ? error.stack?.slice(0, MAX_STACK) : undefined,
    path: `${window.location.pathname}${window.location.search}`,
  });
  // keepalive: the report still goes when the person leaves the page right away.
  fetch("/api/errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
