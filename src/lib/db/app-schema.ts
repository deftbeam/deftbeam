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
  (table) => [index("project_organization_id_idx").on(table.organizationId)],
);
