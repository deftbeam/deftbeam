import { pageViewsEnabled } from "@/lib/analytics";
import { env } from "@/lib/env";

import { PageViews } from "./page-views";

/** Counts page views on every page (listed in everyPage); nothing while they're off. */
export function AnalyticsPageViews() {
  return pageViewsEnabled(env) ? <PageViews /> : null;
}
