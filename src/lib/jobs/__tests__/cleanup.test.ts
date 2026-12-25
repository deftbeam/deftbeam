import { describe, expect, it, vi } from "vitest";

import { organization, organizationDeletion, user } from "@/lib/db/schema";
import type { Env } from "@/lib/env/schema";

import { removeDueOrganizations, removeExpiredSandboxes } from "../cleanup";
import type { JobDatabase } from "../define";
import type { OrganizationCleanup } from "../organization-cleanup";
import type { SandboxCleanup } from "../sandbox-cleanup";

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
  it("runs features' cleanups for each sandbox before deleting its rows", async () => {
    const log: string[] = [];
    const db = fakeDatabase(
      [
        { organizationId: "org-1", userIds: ["owner-1", "teammate-1"] },
        { organizationId: "org-2", userIds: ["owner-2"] },
      ],
      log,
    );
    const cleanup = vi.fn<SandboxCleanup>(async () => {
      log.push("feature cleanup");
    });

    expect(await removeExpiredSandboxes({ env, db }, new Date(), [cleanup])).toBe(2);
    expect(cleanup.mock.calls).toEqual([
      [
        { organizationIds: ["org-1"], userIds: ["owner-1", "teammate-1"] },
        { env, db },
      ],
      [
        { organizationIds: ["org-2"], userIds: ["owner-2"] },
        { env, db },
      ],
    ]);
    const steps = ["feature cleanup", "delete organizations", "delete users"];
    expect(log).toEqual([...steps, ...steps]);
  });

  it("keeps only the sandbox whose cleanup fails, and reports it after the others", async () => {
    const log: string[] = [];
    const db = fakeDatabase(
      [
        { organizationId: "locked", userIds: ["owner-1"] },
        { organizationId: "org-2", userIds: ["owner-2"] },
      ],
      log,
    );
    const cleanup: SandboxCleanup = async ({ organizationIds }) => {
      if (organizationIds.includes("locked")) {
        throw new Error("the storage refused to delete a file");
      }
    };
    await expect(removeExpiredSandboxes({ env, db }, new Date(), [cleanup])).rejects.toThrow(
      "the storage refused",
    );
    expect(log).toEqual(["delete organizations", "delete users"]);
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

/**
 * A database whose due deletions are `due`, recording every delete, in order. Reads see what `due`
 * holds at that moment, so a test can change it while the job runs, as an owner or a webhook would.
 */
function dueDatabase(due: Due[], log: string[]) {
  // The job goes through the organizations in the order of its first read.
  const queue = due.map(({ organizationId }) => organizationId);
  const current = () => due.filter(({ organizationId }) => organizationId === queue[0]);
  const tx = {
    execute: async () => {},
    select: () => ({
      from: (table: unknown) =>
        table === organization
          ? { where: () => ({ for: async () => void log.push("lock") }) }
          : { leftJoin: () => ({ where: () => ({ for: async () => current() }) }) },
    }),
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
  const db = {
    select: () => ({ from: () => ({ where: async () => [...due] }) }),
    transaction: async (run: (transaction: typeof tx) => Promise<unknown>) => {
      try {
        return await run(tx);
      } finally {
        queue.shift();
      }
    },
  };
  return { db: db as unknown as JobDatabase, tx: tx as unknown as JobDatabase };
}

const free = { plan: null, status: null, cancelAt: null };

describe("removeDueOrganizations", () => {
  it("runs features' cleanups for each due organization, then deletes it", async () => {
    const log: string[] = [];
    const { db, tx } = dueDatabase(
      [
        { organizationId: "org-1", ...free },
        // Ending at the period's end: nothing keeps charging once it's gone.
        { organizationId: "org-2", plan: "pro", status: "active", cancelAt: new Date() },
      ],
      log,
    );
    const cleanup = vi.fn<OrganizationCleanup>(async () => {
      log.push("feature cleanup");
    });
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(2);
    expect(cleanup.mock.calls).toEqual([
      [["org-1"], { env, db: tx }],
      [["org-2"], { env, db: tx }],
    ]);
    const steps = ["lock", "feature cleanup", "delete organizations"];
    expect(log).toEqual([...steps, ...steps]);
  });

  it("keeps only the organization whose cleanup fails, and reports it after the others", async () => {
    const log: string[] = [];
    const { db } = dueDatabase(
      [
        { organizationId: "locked", ...free },
        { organizationId: "org-2", ...free },
      ],
      log,
    );
    const cleanup: OrganizationCleanup = async ([organizationId]) => {
      if (organizationId === "locked") throw new Error("the storage refused to delete a file");
      log.push(`cleaned ${organizationId}`);
    };
    await expect(removeDueOrganizations({ env, db }, new Date(), [cleanup])).rejects.toThrow(
      "the storage refused",
    );
    expect(log).toEqual(["lock", "lock", "cleaned org-2", "delete organizations"]);
  });

  it("cancels the deletion of one that subscribed again, and keeps it", async () => {
    const log: string[] = [];
    const { db } = dueDatabase(
      [{ organizationId: "org-1", plan: "pro", status: "active", cancelAt: null }],
      log,
    );
    const cleanup = vi.fn(async () => {});
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(0);
    expect(cleanup).not.toHaveBeenCalled();
    expect(log).toEqual(["lock", "cancel deletions"]);
  });

  it("deletes nothing when a cleanup fails, so the next run tries again", async () => {
    const log: string[] = [];
    const { db } = dueDatabase([{ organizationId: "org-1", ...free }], log);
    await expect(
      removeDueOrganizations({ env, db }, new Date(), [
        async () => {
          throw new Error("storage unreachable");
        },
      ]),
    ).rejects.toThrow("storage unreachable");
    expect(log).toEqual(["lock"]);
  });

  it("keeps one whose owner called the deletion off while the job was at another", async () => {
    const log: string[] = [];
    const due: Due[] = [
      { organizationId: "org-1", ...free },
      { organizationId: "called-off", ...free },
    ];
    const { db } = dueDatabase(due, log);
    const cleanup = vi.fn<OrganizationCleanup>(async () => {
      due.splice(1, 1);
    });
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(log).toEqual(["lock", "delete organizations", "lock"]);
  });

  it("keeps one that subscribed again while the job was at another", async () => {
    const log: string[] = [];
    const due: Due[] = [
      { organizationId: "org-1", ...free },
      { organizationId: "subscribed", ...free },
    ];
    const { db } = dueDatabase(due, log);
    const cleanup = vi.fn<OrganizationCleanup>(async () => {
      due[1] = { organizationId: "subscribed", plan: "pro", status: "active", cancelAt: null };
    });
    expect(await removeDueOrganizations({ env, db }, new Date(), [cleanup])).toBe(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(log).toEqual(["lock", "delete organizations", "lock", "cancel deletions"]);
  });
});
