import { eq } from "drizzle-orm";

import type { db } from ".";
import { organization } from "./schema";

/** The transaction a `db.transaction()` callback is given. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Locks the organization's row until the transaction ends, so limit checks for one organization
 * run one at a time: two requests at the limit can't both pass the count. Call it first in the
 * transaction that counts and then writes.
 */
export async function lockOrganization(tx: Transaction, organizationId: string): Promise<void> {
  await tx
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for("update");
}
