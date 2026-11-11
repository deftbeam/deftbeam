import { analyticsEnabled } from "@/lib/analytics";
import { env } from "@/lib/env";

import { PageViews } from "./page-views";

/** Counts page views on every page (listed in everyPage); nothing at all while analytics is off. */
export function AnalyticsPageViews() {
  return analyticsEnabled(env) ? <PageViews /> : null;
}
