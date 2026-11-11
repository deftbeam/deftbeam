import "server-only";

import { analyticsAuthExtension } from "@/lib/analytics/server";

import type { AuthExtension } from "./extension";

// The auth modules ./server.ts adds to the sign-in setup. A module's browser-side plugins go in
// ./client-extensions.ts.

/**
 * Their Better Auth plugins, added before `nextCookies()`. One literal list on purpose: Better
 * Auth infers the session's fields and the API's endpoints from the plugins' exact types.
 */
export const authExtensionPlugins = [] as const;

/** Their part in the settings Better Auth takes only once (see ./extension.ts), in order. */
export const authExtensions: AuthExtension[] = [analyticsAuthExtension];
