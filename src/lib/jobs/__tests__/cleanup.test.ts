import { describe, expect, it, vi } from "vitest";

import { organization, organizationDeletion, user } from "@/lib/db/schema";
import type { Env } from "@/lib/env/schema";

import { removeDueOrganizations, removeExpiredSandboxes } from "../cleanup";
import type { JobDatabase } from "../define";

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

type Due = {
  organizationId: string;
  plan: string | null;
  status: string | null;
  cancelAt: Date | null;
};

/** A database whose due deletions are `due`, recording every delete, in order. */
function dueDatabase(due: Due[], log: string[]) {
  const db = {
    select: () => ({ from: () => ({ leftJoin: () => ({ where: async () => due }) }) }),
    delete: (table: unknown) => ({
      where: async () => {
        log.push(
          table === organization
            ? "delete organizations"
            : table === organizationDeletion
              ? "cancel deletions"
              : "delete other",
        );
      },
    }),
  };
  return db as unknown as JobDatabase;
}

const free = { plan: null, status: null, cancelAt: null };

describe("removeDueOrganizations", () => {
  it("runs features' cleanups with the due organizations, then deletes them", async () => {
    const log: string[] = [];
    const db = dueDatabase(
      [
        { organizationId: "org-1", ...free },
        // Ending at the period's end: nothing keeps charging once it's gone.
        { organizationId: "org-2", plan: "pro", status: "active", cancelAt: new Date() },
      ],
      log,
    );
    const cleanup = vi.fn(async () => {
      log.push("feature cleanup");
    });
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(2);
    expect(cleanup).toHaveBeenCalledWith(["org-1", "org-2"], { env, db });
    expect(log).toEqual(["feature cleanup", "delete organizations"]);
  });

  it("cancels the deletion of one that subscribed again, and keeps it", async () => {
    const log: string[] = [];
    const db = dueDatabase(
      [{ organizationId: "org-1", plan: "pro", status: "active", cancelAt: null }],
      log,
    );
    const cleanup = vi.fn(async () => {});
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(0);
    expect(cleanup).not.toHaveBeenCalled();
    expect(log).toEqual(["cancel deletions"]);
  });

  it("deletes nothing when a cleanup fails, so the next run tries again", async () => {
    const log: string[] = [];
    const db = dueDatabase([{ organizationId: "org-1", ...free }], log);
    await expect(
      removeDueOrganizations({ env, db }, new Date(), [
        async () => {
          throw new Error("storage unreachable");
        },
      ]),
    ).rejects.toThrow("storage unreachable");
    expect(log).toEqual([]);
  });
});
