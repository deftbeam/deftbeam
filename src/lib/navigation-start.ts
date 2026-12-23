/**
 * The browser event sent when Next.js starts going to another page, with the address as `detail`.
 * src/instrumentation-client.ts sends it; NavigationProgress (src/components) shows it.
 */
export const NAVIGATION_START = "app:navigation-start";
