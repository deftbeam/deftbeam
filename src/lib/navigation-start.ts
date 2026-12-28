/**
 * The browser event sent when Next.js starts going to another page, with a `NavigationStart` as
 * `detail`. src/instrumentation-client.ts sends it; NavigationProgress and ScrollToHash
 * (src/components) act on it.
 */
export const NAVIGATION_START = "app:navigation-start";

export type NavigationStart = {
  url: string;
  /** `traverse` is back or forward. */
  type: "push" | "replace" | "traverse";
};
