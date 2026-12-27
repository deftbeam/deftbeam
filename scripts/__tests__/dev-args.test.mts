import { describe, expect, it } from "vitest";

import { parseDevArgs } from "../dev-args.mjs";

describe("parseDevArgs", () => {
  it("leaves seeding off by default and forwards Next.js flags untouched", () => {
    expect(parseDevArgs(["--turbopack", "-p", "3005"], {})).toEqual({
      error: null,
      seed: null,
      nextArgs: ["--turbopack", "-p", "3005"],
    });
  });

  it("parses --seed, --seed=full, --seed=minimal, and strips them from nextArgs", () => {
    expect(parseDevArgs(["--seed", "--hostname", "127.0.0.1"], {})).toEqual({
      error: null,
      seed: "full",
      nextArgs: ["--hostname", "127.0.0.1"],
    });
    expect(parseDevArgs(["--seed=full"], {})).toEqual({
      error: null,
      seed: "full",
      nextArgs: [],
    });
    expect(parseDevArgs(["--seed=minimal"], {})).toEqual({
      error: null,
      seed: "minimal",
      nextArgs: [],
    });
  });

  it("reads DEV_SEED when no CLI flag is passed, and lets CLI flags override it", () => {
    for (const value of ["1", "true", "TRUE", "yes", "full"]) {
      expect(parseDevArgs([], { DEV_SEED: value }).seed).toBe("full");
    }
    expect(parseDevArgs([], { DEV_SEED: "minimal" }).seed).toBe("minimal");
    for (const value of ["", "0", "false", "no"]) {
      expect(parseDevArgs([], { DEV_SEED: value }).seed).toBeNull();
    }
    expect(parseDevArgs(["--no-seed"], { DEV_SEED: "1" })).toEqual({
      error: null,
      seed: null,
      nextArgs: [],
    });
    expect(parseDevArgs(["--seed=minimal"], { DEV_SEED: "full" }).seed).toBe("minimal");
  });

  it("reports an error for unknown --seed values or invalid DEV_SEED", () => {
    expect(parseDevArgs(["--seed=huge"], {}).error).toMatch(/Unknown value for --seed/);
    expect(parseDevArgs([], { DEV_SEED: "maybe" }).error).toMatch(/Invalid DEV_SEED/);
  });
});
