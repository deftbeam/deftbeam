import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { organization, user } from "./auth-schema";

// Your product's tables. "project" is the example feature: copy its shape for new org-owned
// data. Every org-owned table has an organizationId that cascades on delete, and every query
// filters by it (see src/features/projects/queries.ts).
export const project = pgTable(
  "project",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    // Kept when the creator's account is deleted; the project belongs to the organization.
    createdById: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // In the list's order, so a page reads only its own rows however many projects there are.
    index("project_organization_created_idx").on(table.organizationId, table.createdAt, table.id),
    index("project_created_by_idx").on(table.createdById),
  ],
);

// An organization an owner chose to delete: it stays, working as before, until `deleteAfter`, when
// the daily cleanup job deletes it with everything it owns (src/lib/jobs/cleanup.ts). Until then
// an owner can cancel. One row per organization; gone with it, or when canceled.
export const organizationDeletion = pgTable("organization_deletion", {
  organizationId: text()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  requestedById: text().references(() => user.id, { onDelete: "set null" }),
  requestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  deleteAfter: timestamp({ withTimezone: true }).notNull(),
});
