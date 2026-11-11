// A few reports a minute per address, for the public reporting routes (/api/errors,
// /api/csp-report). Per server process, which is enough to stop a page in a loop or a script
// filling the error service; it isn't a security boundary.

const PER_MINUTE = 10;

export function createReportLimiter(perMinute = PER_MINUTE) {
  const recent = new Map<string, number[]>();
  return function allowed(key: string, now = Date.now()) {
    const times = (recent.get(key) ?? []).filter((time) => now - time < 60_000);
    if (times.length >= perMinute) return false;
    recent.set(key, [...times, now]);
    // Forget quiet addresses so the map can't grow without end.
    if (recent.size > 10_000) recent.clear();
    return true;
  };
}
