import { describe, expect, it } from "vitest";

import {
  hoursLeft,
  MAX_LIVE_SANDBOXES,
  SANDBOX_HOURS,
  SANDBOXES_PER_VISITOR_PER_HOUR,
  sandboxExpiry,
  sandboxRefusal,
} from "../limits";

describe("sandboxRefusal", () => {
  it("lets a visitor start sandboxes up to the hourly limit", () => {
    expect(
      sandboxRefusal({ fromVisitorLastHour: SANDBOXES_PER_VISITOR_PER_HOUR - 1, live: 0 }),
    ).toBeNull();
    expect(sandboxRefusal({ fromVisitorLastHour: SANDBOXES_PER_VISITOR_PER_HOUR, live: 0 })).toBe(
      "tooManyFromYou",
    );
  });

  it("refuses everyone once the demo holds its maximum", () => {
    expect(sandboxRefusal({ fromVisitorLastHour: 0, live: MAX_LIVE_SANDBOXES - 1 })).toBeNull();
    expect(sandboxRefusal({ fromVisitorLastHour: 0, live: MAX_LIVE_SANDBOXES })).toBe("demoFull");
  });

  it("reports the visitor's own limit first", () => {
    expect(
      sandboxRefusal({
        fromVisitorLastHour: SANDBOXES_PER_VISITOR_PER_HOUR,
        live: MAX_LIVE_SANDBOXES,
      }),
    ).toBe("tooManyFromYou");
  });
});

describe("sandbox lifetime", () => {
  const start = new Date("2026-11-01T10:00:00Z");

  it("expires after its lifetime", () => {
    expect(sandboxExpiry(start).getTime() - start.getTime()).toBe(SANDBOX_HOURS * 3600 * 1000);
  });

  it("counts whole hours left, and at least one until it expires", () => {
    const expires = sandboxExpiry(start);
    expect(hoursLeft(expires, start)).toBe(SANDBOX_HOURS);
    expect(hoursLeft(expires, new Date(expires.getTime() - 90 * 60 * 1000))).toBe(2);
    expect(hoursLeft(expires, new Date(expires.getTime() - 60 * 1000))).toBe(1);
  });
});
