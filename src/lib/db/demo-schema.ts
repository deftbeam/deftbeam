import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { invitation, organization } from "./auth-schema";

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

// The emails a sandbox would have sent, which the demo keeps instead of sending (its inbox,
// /inbox): to its accounts and to the addresses it invited. Deleted with the organization.
export const demoEmail = pgTable(
  "demo_email",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    to: text().notNull(),
    subject: text().notNull(),
    html: text().notNull(),
    /** Set when it's an invitation, so the inbox can open it as the invitee. */
    invitationId: text().references(() => invitation.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("demo_email_organization_idx").on(table.organizationId, table.createdAt)],
);
