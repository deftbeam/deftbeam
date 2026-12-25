import type { Env } from "@/lib/env/schema";

import type { JobDatabase } from "./define";

/**
 * Deletes what a feature keeps for these organizations outside the database, such as stored
 * files, while the rows that point to it still exist. Runs before an organization whose deletion
 * came due is deleted (src/lib/jobs/cleanup.ts), which cascades through the database but skips the
 * auth extensions' `beforeDeleteOrganization` and `afterDeleteOrganization`: a feature with one of
 * those adds the same work here. Job code (runs outside Next.js too), so it uses the `env` and
 * `db` it's given: that `db` is the deletion's transaction, which holds the organization's lock, so a
 * write through another connection could wait for it forever, and an error from the database ends it
 * even when caught (wrap a query that may fail in `db.transaction()`). It runs again if the deletion
 * fails after it, so make it safe to repeat.
 */
export type OrganizationCleanup = (
  organizationIds: string[],
  context: { env: Env; db: JobDatabase },
) => Promise<void>;

/** Every feature's cleanup for deleted organizations, run in order. Empty in a fresh copy. */
export const organizationCleanups: OrganizationCleanup[] = [];
