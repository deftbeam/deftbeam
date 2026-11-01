import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { organization } from "./auth-schema";

// The public demo's sandboxes (DEMO_MODE, src/features/demo): one per visitor who started one.
// Empty unless the demo is on. The daily cleanup deletes each sandbox's accounts and organization
// once it expires, which deletes this row and everything the organization owns.
export const demoSandbox = pgTable(
  "demo_sandbox",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** The owner first, then the sample teammates: every account the sandbox created. */
    userIds: text().array().notNull(),
    /** Who started it, as a keyed hash of their IP address, for the per-visitor limit. */
    visitor: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    index("demo_sandbox_visitor_idx").on(table.visitor, table.createdAt),
    index("demo_sandbox_expires_at_idx").on(table.expiresAt),
  ],
);
