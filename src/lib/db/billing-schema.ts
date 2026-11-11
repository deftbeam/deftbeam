import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

import { organization } from "./auth-schema";

// One row per organization that has ever started checkout. It mirrors the payment provider's
// subscription and is written ONLY by the billing webhook (src/app/api/billing/webhook), never
// by the checkout success page, so the provider stays the single source of truth.
export const billingAccount = pgTable("billing_account", {
  organizationId: text()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  provider: text().notNull(),
  // Not unique: some providers keep one customer per email address, so one person paying for two
  // organizations is the same customer in both.
  customerId: text(),
  subscriptionId: text().unique(),
  /** A PlanId from src/lib/billing/plans.ts. */
  plan: text().notNull().default("free"),
  interval: text(),
  /** The provider's subscription status: active, trialing, past_due, canceled, ... */
  status: text(),
  currentPeriodEnd: timestamp({ withTimezone: true }),
  /** When a scheduled cancellation takes effect; null when the subscription renews. */
  cancelAt: timestamp({ withTimezone: true }),
  /** Units of the plan's price: the member count on per-member plans, 1 otherwise. */
  quantity: integer().notNull().default(1),
  /** When the free trial ends (or ended); null without one. */
  trialEnd: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Every webhook event already processed, keyed by the provider's event ID. Providers deliver
// at least once and retry on errors, so this table is what makes processing idempotent.
export const billingEvent = pgTable("billing_event", {
  id: text().primaryKey(),
  provider: text().notNull(),
  type: text().notNull(),
  processedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// One-time purchases (credit packs and the like), one row per purchase, written ONLY by the
// billing webhook. Keyed by the provider's purchase ID, since more than one event can report the
// same purchase. What a product's units mean is up to the feature that sells it.
export const billingPurchase = pgTable(
  "billing_purchase",
  {
    /** The provider's ID for the purchase (Stripe's checkout session). */
    id: text().primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text().notNull(),
    product: text().notNull(),
    units: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /**
     * Set when the purchase was refunded in full or lost a chargeback: what it gave is taken
     * back, so features count only rows where this is null.
     */
    refundedAt: timestamp({ withTimezone: true }),
    /** "refund" or "chargeback". */
    refundReason: text(),
  },
  (table) => [index("billing_purchase_organization_idx").on(table.organizationId, table.product)],
);

// The "your trial ends soon" emails already sent, one row per trial, so the daily reminder job
// (src/lib/billing/jobs.ts) sends each one once. Kept apart from billing_account, which only the
// webhook writes.
export const trialReminder = pgTable(
  "trial_reminder",
  {
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    trialEnd: timestamp({ withTimezone: true }).notNull(),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.trialEnd] })],
);
