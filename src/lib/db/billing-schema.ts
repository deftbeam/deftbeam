import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
  /** A PlanId from src/config/plans.ts. */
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
    /**
     * What was charged, after discounts and before tax, in the smallest unit of `currency`. Both are
     * null for purchases from before this was kept, or when the provider didn't say.
     */
    amountCents: bigint({ mode: "number" }),
    /** Upper case, such as USD. */
    currency: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /**
     * Set when the purchase was refunded in full or lost a chargeback: what it gave is taken
     * back, so features count only rows where this is null.
     */
    refundedAt: timestamp({ withTimezone: true }),
    /** "refund" or "chargeback". */
    refundReason: text(),
  },
  (table) => [
    index("billing_purchase_organization_idx").on(table.organizationId, table.product),
    check("billing_purchase_units_check", sql`${table.units} > 0`),
    check("billing_purchase_amount_check", sql`${table.amountCents} >= 0`),
    // An amount says nothing without its currency.
    check(
      "billing_purchase_currency_check",
      sql`(${table.amountCents} is null) = (${table.currency} is null)`,
    ),
  ],
);
