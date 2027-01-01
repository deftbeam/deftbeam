import type { PgBoss, SendOptions } from "pg-boss";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EnqueueOptions, JobContext } from "../define";

const ran: string[] = [];
const reported = vi.hoisted(() => [] as { message: string; context: unknown }[]);

vi.mock("@/lib/errors", () => ({
  reportError: async (error: Error, context: unknown) => {
    reported.push({ message: error.message, context });
  },
}));

vi.mock("../registry", () => ({
  jobs: [
    {
      name: "works",
      options: { retryLimit: 2 },
      run: async (data: { id: string }) => {
        ran.push(data.id);
      },
    },
    {
      name: "breaks",
      options: { retryLimit: 1 },
      describe: (data: { id: string }) => `item ${data.id}`,
      run: async () => {
        throw new Error("boom");
      },
    },
    { name: "daily", daily: true, options: { retryLimit: 0 }, run: async () => {} },
  ],
}));

const { runDueJobs, runJob } = await import("../runner");

const context = {} as JobContext;

/** Just enough of pg-boss for runDueJobs: queues of waiting jobs, and a record of the calls. */
function fakeBoss(queued: Record<string, { id: string; data: object }[]>) {
  const calls: string[] = [];
  const boss = {
    createQueue: vi.fn(async () => {}),
    send: vi.fn(async (name: string, _data: unknown, options: object) => {
      calls.push(`send ${name} ${JSON.stringify(options)}`);
      return "id";
    }),
    fetch: vi.fn(async (name: string) => {
      const next = queued[name]?.shift();
      return next ? [{ ...next, retryCount: 0 }] : [];
    }),
    complete: vi.fn(async (name: string, id: string) => calls.push(`complete ${name} ${id}`)),
    fail: vi.fn(async (name: string, id: string) => calls.push(`fail ${name} ${id}`)),
    supervise: vi.fn(async () => calls.push("supervise")),
  };
  return { boss: boss as unknown as PgBoss, calls };
}

describe("runDueJobs", () => {
  afterEach(() => {
    ran.length = 0;
    vi.restoreAllMocks();
  });

  it("runs every due job, completing or failing each, then does pg-boss's upkeep", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { boss, calls } = fakeBoss({
      works: [
        { id: "w1", data: { id: "a" } },
        { id: "w2", data: { id: "b" } },
      ],
      breaks: [{ id: "b1", data: { id: "c" } }],
    });

    expect(await runDueJobs(boss, context, Date.now() + 10_000)).toBe(3);
    expect(ran).toEqual(["a", "b"]);
    expect(calls).toContain("complete works w1");
    expect(calls).toContain("complete works w2");
    expect(calls).toContain("fail breaks b1");
    expect(calls.at(-1)).toBe("supervise");
  });

  it("queues each daily job at most once per UTC day", async () => {
    const { boss, calls } = fakeBoss({});
    await runDueJobs(boss, context, Date.now() + 10_000);
    const sent = calls.filter((call) => call.startsWith("send"));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("send daily");
    expect(sent[0]).toContain('"singletonKey":"daily"');
    expect(sent[0]).toContain('"singletonSeconds":86400');
  });

  it("starts no jobs after the deadline", async () => {
    const { boss } = fakeBoss({ works: [{ id: "w1", data: { id: "a" } }] });
    expect(await runDueJobs(boss, context, Date.now() - 1)).toBe(0);
    expect(ran).toEqual([]);
  });
});

describe("runJob", () => {
  beforeEach(() => {
    reported.length = 0;
  });
  afterEach(() => vi.restoreAllMocks());

  const breaks = {
    name: "breaks",
    options: { retryLimit: 1 },
    describe: (data: { id: string }) => `item ${data.id}`,
    run: async () => {
      throw new Error("boom");
    },
  };

  it("warns about a failure that will be retried, reports it, and rethrows it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      runJob(breaks as never, { id: "j1", data: { id: "c" }, retryCount: 0 }, context),
    ).rejects.toThrow("boom");
    expect(warn).toHaveBeenCalledWith(
      "[jobs] job failed, will retry (job=breaks, id=j1, about=item c, attempt=1)",
      expect.objectContaining({ message: "boom" }),
    );
    expect(reported).toEqual([
      {
        message: "boom",
        context: {
          source: "job",
          level: "warning",
          job: { name: "breaks", id: "j1", attempt: 1, final: false },
        },
      },
    ]);
  });

  it("logs and reports an error once the last attempt fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      runJob(breaks as never, { id: "j1", data: { id: "c" }, retryCount: 1 }, context),
    ).rejects.toThrow("boom");
    expect(error).toHaveBeenCalledWith(
      "[jobs] job failed, no retries left (job=breaks, id=j1, about=item c, attempt=2)",
      expect.objectContaining({ message: "boom" }),
    );
    expect(reported[0]!.context).toMatchObject({
      level: "error",
      job: { attempt: 2, final: true },
    });
  });
});

describe("sendJob", () => {
  it("sends the job's options, plus its dedupe key when it has one", async () => {
    const { sendJob } = await import("../runner");
    const send = vi.fn(async () => "id");
    const boss = { send } as unknown as PgBoss;
    await sendJob(boss, { name: "plain", options: { retryLimit: 1 }, run: async () => {} }, null);
    await sendJob(
      boss,
      {
        name: "deduped",
        options: { retryLimit: 2 },
        dedupeKey: (data: { organizationId: string }) => data.organizationId,
        run: async () => {},
      },
      { organizationId: "org_1" },
    );
    expect(send).toHaveBeenNthCalledWith(1, "plain", null, { retryLimit: 1 });
    expect(send).toHaveBeenNthCalledWith(
      2,
      "deduped",
      { organizationId: "org_1" },
      { retryLimit: 2, singletonKey: "org_1" },
    );
  });

  it("delays the job, or gives it an ID, when asked", async () => {
    const { sendJob } = await import("../runner");
    const send = vi.fn(async () => "id");
    const boss = { send } as unknown as PgBoss;
    const job = { name: "later", options: { retryLimit: 0 }, run: async () => {} };
    await sendJob(boss, job, null, { delaySeconds: 30 });
    await sendJob(boss, job, null, {});
    await sendJob(boss, job, null, { id: "own-id" });
    expect(send).toHaveBeenNthCalledWith(1, "later", null, { retryLimit: 0, startAfter: 30 });
    expect(send).toHaveBeenNthCalledWith(2, "later", null, { retryLimit: 0 });
    expect(send).toHaveBeenNthCalledWith(3, "later", null, { retryLimit: 0, id: "own-id" });
  });

  it("queues the job on the transaction it's given", async () => {
    const { sendJob } = await import("../runner");
    const execute = vi.fn(async () => [{ id: "job_1" }]);
    const send = vi.fn(
      async (_name: string, _data: unknown, options: Required<Pick<SendOptions, "db">>) =>
        (await options.db.executeSql("INSERT ... $1", ["row"])).rows[0].id,
    );
    const job = { name: "together", options: {}, run: async () => {} };
    const tx = { execute } as unknown as NonNullable<EnqueueOptions["tx"]>;
    await sendJob({ send } as unknown as PgBoss, job, null, { tx });
    expect(execute).toHaveBeenCalledOnce();
  });
});
