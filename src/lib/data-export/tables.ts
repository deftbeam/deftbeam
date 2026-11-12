// Where every table's data goes in the data exports (docs/privacy-and-data.md). Every table in
// src/lib/db/schema.ts has exactly one line here: which exports include it, or why none does.
// ./tables.test.ts fails for a table without one, so a new table can't leave data out of the
// exports, or put it in, without someone deciding. Plain TypeScript, for that test.

export type TableExport = { table: string } & (
  | {
      /** The exports that include its rows (only the person's, or only the organization's). */
      in: "account"[];
    }
  | {
      /** Why no export includes it. */
      notExported: string;
    }
);

const ORGANIZATION_DATA = "organization data, not a person's: not in the account export";

/** The kit's own tables. Features and modules add theirs to `tableExports` below. */
const kitTables: TableExport[] = [
  { table: "user", in: ["account"] },
  { table: "session", in: ["account"] },
  // Which sign-in methods are linked; never tokens or the password hash.
  { table: "account", in: ["account"] },
  { table: "verification", notExported: "short-lived sign-in links and codes" },
  { table: "organization", notExported: ORGANIZATION_DATA },
  // A person's memberships: the organization's name and their role.
  { table: "member", in: ["account"] },
  { table: "invitation", notExported: ORGANIZATION_DATA },
  { table: "billing_account", notExported: ORGANIZATION_DATA },
  {
    table: "billing_event",
    notExported: "the payment provider's event IDs, kept to process each once",
  },
  { table: "billing_purchase", notExported: ORGANIZATION_DATA },
  { table: "trial_reminder", notExported: "which trial reminder emails were sent" },
  { table: "notification", in: ["account"] },
  { table: "notification_preference", in: ["account"] },
  { table: "analytics_opt_out", in: ["account"] },
  { table: "project", notExported: ORGANIZATION_DATA },
  { table: "demo_sandbox", notExported: "the public demo's sandboxes, deleted after a day" },
  { table: "demo_email", notExported: "the public demo's inbox, deleted with its sandbox" },
];

export const tableExports: TableExport[] = [...kitTables];
