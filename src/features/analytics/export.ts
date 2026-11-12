import "server-only";

import { hasOptedOut } from "@/lib/analytics/server";
import type { AccountExporter } from "@/lib/data-export/types";

// Analytics' part of a person's export (listed in `accountExporters`): their choice on /account.
// The events themselves are in the analytics service, not here (docs/analytics.md).
export const analyticsExport: AccountExporter = {
  name: "usageAnalytics",
  async rows(userId) {
    return [{ includeMyUsage: !(await hasOptedOut(userId)) }];
  },
};
