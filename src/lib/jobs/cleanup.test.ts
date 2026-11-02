import { describe, expect, it, vi } from "vitest";

import { organization, user } from "@/lib/db/schema";
import type { Env } from "@/lib/env-schema";

import { removeExpiredSandboxes } from "./cleanup";
import type { JobDatabase } from "./define";

/** A database that returns `expired` sandboxes and records every delete, in order. */
function fakeDatabase(expired: { organizationId: string; userIds: string[] }[], log: string[]) {
  const db = {
    select: () => ({ from: () => ({ where: async () => expired }) }),
    delete: (table: unknown) => ({
      where: async () => {
        log.push(
          table === organization
            ? "delete organizations"
            : table === user
              ? "delete users"
              : "delete other",
        );
      },
    }),
  };
  return db as unknown as JobDatabase;
}

const env = {} as Env;

describe("removeExpiredSandboxes", () => {
  it("runs features' cleanups with the sandboxes' IDs before deleting their rows", async () => {
    const log: string[] = [];
    const db = fakeDatabase(
      [
        { organizationId: "org-1", userIds: ["owner-1", "teammate-1"] },
        { organizationId: "org-2", userIds: ["owner-2"] },
      ],
      log,
    );
    const cleanup = vi.fn(async () => {
      log.push("feature cleanup");
    });

    expect(await removeExpiredSandboxes({ env, db }, new Date(), [cleanup])).toBe(2);
    expect(cleanup).toHaveBeenCalledWith(
      { organizationIds: ["org-1", "org-2"], userIds: ["owner-1", "teammate-1", "owner-2"] },
      { env, db },
    );
    expect(log).toEqual(["feature cleanup", "delete organizations", "delete users"]);
  });

  it("deletes nothing when a cleanup fails, so the next run tries again", async () => {
    const log: string[] = [];
    const db = fakeDatabase([{ organizationId: "org-1", userIds: ["owner-1"] }], log);
    await expect(
      removeExpiredSandboxes({ env, db }, new Date(), [
        async () => {
          throw new Error("storage unreachable");
        },
      ]),
    ).rejects.toThrow("storage unreachable");
    expect(log).toEqual([]);
  });

  it("does nothing without expired sandboxes", async () => {
    const log: string[] = [];
    const cleanup = vi.fn(async () => {});
    expect(
      await removeExpiredSandboxes({ env, db: fakeDatabase([], log) }, new Date(), [cleanup]),
    ).toBe(0);
    expect(cleanup).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });
});
