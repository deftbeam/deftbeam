import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { describeNodeRange, nodeSatisfies, requiredNode } from "../node-version.mjs";

const RANGE = "^22.22.2 || ^24.15.0 || >=26.0.0";

describe("nodeSatisfies", () => {
  it.each([
    ["22.22.2", true],
    ["22.23.0", true],
    ["v22.22.2", true],
    ["24.15.0", true],
    ["24.20.1", true],
    ["26.0.0", true],
    ["27.3.0", true],
    // A prerelease comes before its release, as in semver (what `pnpm install` checks).
    ["26.0.1-nightly20260401abcdef", true],
    ["26.0.0-nightly20260401abcdef", false],
    ["22.22.2-rc.1", false],
    ["not a version", false],
    // Below a line's own floor: the minor or the patch decides.
    ["22.12.0", false],
    ["22.19.0", false],
    ["22.22.1", false],
    ["24.0.0", false],
    ["24.14.9", false],
    // Lines the range leaves out.
    ["20.19.0", false],
    ["23.11.0", false],
    ["25.9.0", false],
  ])("%s -> %s", (version, expected) => {
    expect(nodeSatisfies(version, RANGE)).toBe(expected);
  });

  it("refuses a range form it can't read, rather than passing every version", () => {
    expect(() => nodeSatisfies("22.22.2", "22.x")).toThrow(/engines\.node/);
    expect(() => nodeSatisfies("22.22.2", ">=22.22.2 <23")).toThrow(/engines\.node/);
  });
});

describe("describeNodeRange", () => {
  it("says the range in words", () => {
    expect(describeNodeRange(RANGE)).toBe(
      "22.22.2 or a newer 22.x, 24.15.0 or a newer 24.x, or 26.0.0 or newer",
    );
    expect(describeNodeRange(">=24.0.0")).toBe("24.0.0 or newer");
  });
});

describe("requiredNode", () => {
  it("names the problem when package.json has no engines.node", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "node-version-"));
    const file = path.join(dir, "package.json");
    writeFileSync(file, JSON.stringify({ name: "x" }));
    try {
      expect(() => requiredNode(file)).toThrow(/engines\.node/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("package.json", () => {
  it("states engines.node in a form setup and the doctor can check", () => {
    const range = requiredNode(path.join(import.meta.dirname, "..", "..", "package.json"));
    expect(() => nodeSatisfies(process.versions.node, range)).not.toThrow();
    expect(describeNodeRange(range)).toMatch(/^\d+\.\d+\.\d+ /);
  });
});
