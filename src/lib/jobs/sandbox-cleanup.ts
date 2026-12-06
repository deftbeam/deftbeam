import type { Env } from "@/lib/env/schema";

import type { JobDatabase } from "./define";

/** The public demo's expired sandboxes about to be deleted (src/features/demo). */
export type ExpiredSandboxes = { organizationIds: string[]; userIds: string[] };

/**
 * Deletes what a feature keeps for these sandboxes outside the database, such as stored files,
 * while the rows that point to it still exist. Runs before the organizations and accounts are
 * deleted, which cascades through the database but skips features' own deletion code. Job code
 * (runs outside Next.js too), so it uses the `env` and `db` it's given. It runs again if the
 * cleanup fails after it, so make it safe to repeat.
 */
export type SandboxCleanup = (
  sandboxes: ExpiredSandboxes,
  context: { env: Env; db: JobDatabase },
) => Promise<void>;

/** Every feature's sandbox cleanup, run in order. Empty in a fresh copy. */
export const sandboxCleanups: SandboxCleanup[] = [];
