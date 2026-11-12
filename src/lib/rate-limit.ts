// A few requests per address or person in a time window, for the routes the browser calls on
// its own (/api/errors, /api/csp-report, /api/analytics) and the data exports. Per server
// process, which is enough to stop a page in a loop or a script hammering a route; it isn't a
// security boundary. Core code, so each of those modules can be removed without the others.

const PER_MINUTE = 10;

export function createReportLimiter(perWindow = PER_MINUTE, windowMs = 60_000) {
  const recent = new Map<string, number[]>();
  return function allowed(key: string, now = Date.now()) {
    const times = (recent.get(key) ?? []).filter((time) => now - time < windowMs);
    if (times.length >= perWindow) return false;
    recent.set(key, [...times, now]);
    // Forget quiet keys so the map can't grow without end.
    if (recent.size > 10_000) recent.clear();
    return true;
  };
}
