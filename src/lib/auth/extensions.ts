import "server-only";

import type { SQL } from "drizzle-orm";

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

/**
 * Conditions on the `session` table that a person's own sessions meet. A module whose sessions
 * belong to someone else, such as an operator signed in as the person, adds one, and the
 * person's data export leaves the others out (src/features/account/export.ts).
 */
export const ownSessionConditions: SQL[] = [];
