import "server-only";

import type { BillingExtension } from "./extension";

/** The billing modules, in order. Their background jobs are listed in src/lib/jobs/registry.ts. */
export const billingExtensions: BillingExtension[] = [];
