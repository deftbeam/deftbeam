// Where every table's data goes in the data exports (docs/privacy-and-data.md). Every table in
// src/lib/db/schema.ts has exactly one line here: which exports include it, or why none does.
// ./__tests__/tables.test.ts fails for a table without one, so a new table can't leave data out of
// the exports, or put it in, without someone deciding. Plain TypeScript, for that test.

import { analyticsTables } from "../analytics/export-tables";
import type { TableExport } from "./types";

/** The kit's own tables. Features and modules add theirs to `tableExports` below. */
const kitTables: TableExport[] = [
  // A person's profile; members' names and emails in their organization's export.
  { table: "user", in: ["account", "organization"] },
  { table: "session", in: ["account"] },
  // Which sign-in methods are linked; never tokens or the password hash.
  { table: "account", in: ["account"] },
  { table: "verification", notExported: "short-lived sign-in links and codes" },
  { table: "organization", in: ["organization"] },
  // A person's memberships, and an organization's members.
  { table: "member", in: ["account", "organization"] },
  // Pending ones; never their IDs, which are the links that accept them.
  { table: "invitation", in: ["organization"] },
  // The plan and its dates; never the payment provider's IDs.
  { table: "billing_account", in: ["organization"] },
  {
    table: "billing_event",
    notExported: "the payment provider's event IDs, kept to process each once",
  },
  { table: "billing_purchase", in: ["organization"] },
  { table: "trial_reminder", notExported: "which trial reminder emails were sent" },
  { table: "notification", in: ["account"] },
  { table: "notification_preference", in: ["account"] },
  { table: "project", in: ["organization"] },
  {
    table: "organization_deletion",
    notExported: "when the organization is due to be deleted, shown on every page until then",
  },
  { table: "demo_sandbox", notExported: "the public demo's sandboxes, deleted after a day" },
  { table: "demo_email", notExported: "the public demo's inbox, deleted with its sandbox" },
];

export const tableExports: TableExport[] = [...kitTables, ...analyticsTables];
