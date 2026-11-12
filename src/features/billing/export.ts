import "server-only";

import { asc, eq } from "drizzle-orm";

import type { OrganizationExporter } from "@/lib/data-export/types";
import { db } from "@/lib/db";
import { billingAccount, billingPurchase } from "@/lib/db/schema";

import { purchaseRows, subscriptionRows } from "./export-rows";

// Billing's sections of an organization's export (listed in `organizationExporters`).

export const billingExports: OrganizationExporter[] = [
  {
    name: "subscription",
    async rows(organizationId) {
      const [row] = await db
        .select()
        .from(billingAccount)
        .where(eq(billingAccount.organizationId, organizationId))
        .limit(1);
      return subscriptionRows(row ?? null);
    },
  },
  {
    name: "purchases",
    async rows(organizationId) {
      return purchaseRows(
        await db
          .select()
          .from(billingPurchase)
          .where(eq(billingPurchase.organizationId, organizationId))
          .orderBy(asc(billingPurchase.createdAt)),
      );
    },
  },
];
