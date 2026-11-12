import "server-only";

import { asc, eq } from "drizzle-orm";

import type { AccountExporter } from "@/lib/data-export/types";
import { db } from "@/lib/db";
import { notification, notificationPreference, organization } from "@/lib/db/schema";

// Notifications' part of a person's export (listed in `accountExporters`): what they were told,
// in every organization, and the choices they made.

export const notificationExports: AccountExporter[] = [
  {
    name: "notifications",
    async rows(userId) {
      return db
        .select({
          organization: organization.name,
          type: notification.type,
          data: notification.data,
          readAt: notification.readAt,
          createdAt: notification.createdAt,
        })
        .from(notification)
        .innerJoin(organization, eq(notification.organizationId, organization.id))
        .where(eq(notification.userId, userId))
        .orderBy(asc(notification.createdAt));
    },
  },
  {
    name: "notificationPreferences",
    async rows(userId) {
      return db
        .select({
          type: notificationPreference.type,
          inApp: notificationPreference.inApp,
          email: notificationPreference.email,
        })
        .from(notificationPreference)
        .where(eq(notificationPreference.userId, userId))
        .orderBy(asc(notificationPreference.type));
    },
  },
];
