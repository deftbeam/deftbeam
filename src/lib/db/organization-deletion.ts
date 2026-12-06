// What deleting an organization does to the tables that point at it (docs/organizations.md,
// "Every query is scoped to the organization", rule 4). Plain TypeScript, for
// ./__tests__/organization-deletion.test.ts, which fails for a table that doesn't follow it.
//
// The default needs no line here: an `organizationId` column with a foreign key to `organization`
// and `onDelete: "cascade"`, so the organization's data goes with it. A table whose rows must
// outlive the organization (`onDelete: "set null"`, such as a record of a payment) is listed
// below, saying why it keeps them and what stops the deletion from stranding something the
// organization paid for or still uses: usually a `beforeDeleteOrganization` check that refuses
// it, with an e2e test that tries. A table that holds an organization's ID without a foreign key
// is listed too, with why.

export interface KeptOnOrganizationDeletion {
  /** The table's name in the database. */
  table: string;
  /** Why its rows stay when their organization is deleted. */
  reason: string;
  /**
   * What stops the deletion from leaving the organization's people without something they paid
   * for or still use (the check that refuses it, and its test), or why nothing is stranded.
   */
  guard: string;
}

export const keptOnOrganizationDeletion: KeptOnOrganizationDeletion[] = [];
