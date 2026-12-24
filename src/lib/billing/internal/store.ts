import "server-only";

import { and, eq, isNull, ne, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { billingAccount, billingEvent, billingPurchase, organization } from "@/lib/db/schema";

import { shouldOverwriteSubscription, type BillingStore } from "./process-event";

export const billingStore: BillingStore = {
  transaction: (work) =>
    db.transaction((trx) =>
      work({
        async recordEvent({ id, type, provider }) {
          const inserted = await trx
            .insert(billingEvent)
            .values({ id, type, provider })
            .onConflictDoNothing()
            .returning({ id: billingEvent.id });
          return inserted.length > 0;
        },

        async organizationExists(organizationId) {
          const rows = await trx
            .select({ id: organization.id })
            .from(organization)
            .where(eq(organization.id, organizationId))
            // The lock lockOrganization() takes (lib/db/locks.ts).
            .for("no key update");
          return rows.length > 0;
        },

        async accountVersion(organizationId) {
          const [account] = await trx
            .select({ updatedAt: billingAccount.updatedAt })
            .from(billingAccount)
            .where(eq(billingAccount.organizationId, organizationId));
          return account?.updatedAt ?? null;
        },

        async saveSubscription(provider, s) {
          const [existing] = await trx
            .select({
              subscriptionId: billingAccount.subscriptionId,
              status: billingAccount.status,
            })
            .from(billingAccount)
            .where(eq(billingAccount.organizationId, s.organizationId))
            .for("update");
          if (!shouldOverwriteSubscription(existing, s)) return false;

          const values = {
            provider,
            customerId: s.customerId,
            subscriptionId: s.subscriptionId,
            plan: s.plan,
            interval: s.interval,
            status: s.status,
            currentPeriodEnd: s.currentPeriodEnd,
            cancelAt: s.cancelAt,
            quantity: s.quantity,
            trialEnd: s.trialEnd,
          };
          await trx
            .insert(billingAccount)
            .values({ organizationId: s.organizationId, ...values })
            .onConflictDoUpdate({ target: billingAccount.organizationId, set: values });
          return true;
        },

        async recordPurchase({ purchaseId, provider, organizationId, product, units, paid }) {
          await trx
            .insert(billingPurchase)
            .values({ id: purchaseId, provider, organizationId, product, units, ...paid })
            .onConflictDoNothing();
        },

        async refundPurchase({
          purchaseId,
          provider,
          organizationId,
          product,
          units,
          paid,
          reason,
        }) {
          const refunded = { refundedAt: new Date(), refundReason: reason };
          await trx
            .insert(billingPurchase)
            .values({
              id: purchaseId,
              provider,
              organizationId,
              product,
              units,
              ...paid,
              ...refunded,
            })
            // The first refund's date stays; a later chargeback of the same purchase doesn't
            // move it.
            .onConflictDoUpdate({
              target: billingPurchase.id,
              set: refunded,
              setWhere: isNull(billingPurchase.refundedAt),
            });
        },

        async saveCustomer(provider, organizationId, customerId) {
          await trx
            .insert(billingAccount)
            .values({ organizationId, provider, customerId })
            // A row holding a subscription already has that subscription's customer, written
            // with it; only saveSubscription replaces it. Otherwise a purchase through a new
            // provider (BILLING_PROVIDER switched) would pair its customer with the previous
            // provider's subscription, and a late purchase would split a customer from its
            // subscription.
            .onConflictDoUpdate({
              target: billingAccount.organizationId,
              set: { provider, customerId },
              setWhere: and(
                isNull(billingAccount.subscriptionId),
                or(isNull(billingAccount.customerId), ne(billingAccount.provider, provider)),
              ),
            });
        },
      }),
    ),
};
