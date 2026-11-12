import type { TableExport } from "../data-export/types";

// Product analytics' table in the data exports (listed in src/lib/data-export/tables.ts): the
// person's choice is in their export; the events are kept by the analytics service.
export const analyticsTables: TableExport[] = [{ table: "analytics_opt_out", in: ["account"] }];
