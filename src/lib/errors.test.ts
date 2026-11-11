import { afterEach, describe, expect, it, vi } from "vitest";

import type { Env } from "./env-schema";

const heard = vi.hoisted(() => [] as string[]);

vi.mock("./error-listeners", () => ({
  errorListeners: [
    async () => {
      throw new Error("listener down");
    },
    async (error: Error) => {
      heard.push(error.message);
    },
  ],
}));

const { reportError } = await import("./errors");

afterEach(() => vi.restoreAllMocks());

describe("reportError", () => {
  it("hands the error to every listener, and a failing one stops none of the others", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      reportError(new Error("boom"), { source: "job" }, {} as Env),
    ).resolves.toBeUndefined();
    expect(heard).toEqual(["boom"]);
    expect(warn).toHaveBeenCalledWith(
      "[errors] an error listener failed",
      expect.objectContaining({ message: "listener down" }),
    );
  });
});
