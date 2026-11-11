import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

// People who turned product analytics off in their account settings (docs/analytics.md). A row
// means "don't send my usage"; it goes with the account.
export const analyticsOptOut = pgTable("analytics_opt_out", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
