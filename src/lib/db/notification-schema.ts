import { boolean, index, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { organization, user } from "./auth-schema";

// One row per person told about something, in one organization. Only the type and its values
// are stored, not the text, so each notification shows in the reader's current language
// (types and wording: src/lib/notifications/types.ts and the "notifications" messages).
export const notification = pgTable(
  "notification",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    type: text().notNull(),
    /** The values the type's message needs, such as a member's name. */
    data: jsonb().$type<Record<string, string>>().notNull().default({}),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notification_recipient_idx").on(table.userId, table.organizationId, table.createdAt),
    index("notification_organization_idx").on(table.organizationId),
  ],
);

// What each person chose per notification type. No row means the type's defaults.
export const notificationPreference = pgTable(
  "notification_preference",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text().notNull(),
    inApp: boolean().notNull(),
    email: boolean().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.userId, table.type] })],
);
