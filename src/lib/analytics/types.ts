import type { AnalyticsValue } from "./privacy";

/** One product event or page view, ready to send (docs/analytics.md, "What's sent"). */
export type AnalyticsEvent = {
  /** `$pageview`, or a product event in snake_case (`signed_up`, `project_created`). */
  event: string;
  /** The user's ID; a daily anonymous ID for signed-out visitors; `organization:<id>` otherwise. */
  distinctId: string;
  /** A signed-out visitor: no person profile is made for them. */
  anonymous: boolean;
  /** The organization the event belongs to, as the analytics service's group. */
  organizationId?: string;
  /** Properties to set on that organization's group (its plan, when it was created). */
  group?: Record<string, AnalyticsValue>;
  properties: Record<string, AnalyticsValue>;
  at: Date;
};
