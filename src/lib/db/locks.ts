import { eq } from "drizzle-orm";

import type { db } from ".";
import { organization } from "./schema";

/** The transaction a `db.transaction()` callback is given. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Locks the organization's row until the transaction ends, so limit checks for one organization
 * run one at a time: two requests at the limit can't both pass the count. Call it first in the
 * transaction that counts and then writes.
 *
 * "No key update" is enough: these locks still wait for each other, and for the organization's
 * deletion. A plain "for update" would also hold up every insert of a row that points at the
 * organization (a notification, an activity entry), since its foreign key locks this row too.
 */
export async function lockOrganization(tx: Transaction, organizationId: string): Promise<void> {
  await tx
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for("no key update");
}
