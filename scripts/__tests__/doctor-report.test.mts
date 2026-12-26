import { stripVTControlCharacters } from "node:util";

import { afterEach, describe, expect, it, vi } from "vitest";

import { createReport } from "../doctor/report.mjs";

const next = { failed: "Run it again.", warned: "Read them.", clean: "Ready." };

/** A report whose lines are kept, without colors. */
function collected() {
  const lines: string[] = [];
  const report = createReport((text) => lines.push(stripVTControlCharacters(text)));
  return { report, lines, last: () => lines.at(-1)!.trim() };
}

describe("the doctor's report", () => {
  it("says all is well only when there's nothing to look at", () => {
    const { report, lines, last } = collected();
    report.ok("Node.js 24", "found");
    expect(report.finish(next)).toBe(0);
    expect(lines[0]).toBe("✔ Node.js 24 (found)");
    expect(last()).toBe("✔ Ready.");
  });

  it("counts warnings instead of calling the setup ready, without failing", () => {
    const { report, last } = collected();
    report.warn("Stripe is in test mode", "Use the live key.");
    expect(report.finish(next)).toBe(0);
    expect(last()).toBe("⚠ No problems, but 1 warning to look at. Read them.");
  });

  it("fails on a problem, counting the warnings too", () => {
    const { report, last } = collected();
    report.fail("No database", "Start it.");
    report.warn("One", "Fix.");
    report.warn("Two", "Fix.");
    expect(report.finish(next)).toBe(1);
    expect(last()).toBe("✖ 1 problem to fix and 2 warnings. Run it again.");
  });

  it("indents every line of a fix", () => {
    const { report, lines } = collected();
    report.warn("One", "First,\nsecond.");
    expect(lines).toEqual(["⚠ One\n    First,\n    second."]);
  });
});

describe("its colors", () => {
  afterEach(() => vi.unstubAllEnvs());

  /** What a warning looks like with FORCE_COLOR set to `value`, which is read on import. */
  async function warning(value: string) {
    vi.stubEnv("FORCE_COLOR", value);
    vi.resetModules();
    const lines: string[] = [];
    const fresh = await import("../doctor/report.mjs");
    fresh.createReport((text) => lines.push(text)).warn("One", "Fix.");
    return lines[0];
  }

  it("shows a warning in yellow, and plain where colors are off", async () => {
    expect(await warning("1")).toBe("\u001B[33m⚠ One\u001B[39m\n    Fix.");
    expect(await warning("0")).toBe("⚠ One\n    Fix.");
  });
});
