import {
  inferAdditionalFields,
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { clientExtensionPlugins } from "./client-extensions";
import { organizationAccess } from "./permissions";

/**
 * `fetch`, except that a request that gets no answer (offline, connection dropped) comes back as
 * an error response with a code of its own, translated like the server's (`authErrors` messages).
 * Thrown, it would skip every form's `if (result.error)` and leave the button disabled.
 */
const fetchOrError: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (error) {
    // Canceled by Better Auth itself (a newer session read, say), which handles it.
    if (init?.signal?.aborted) throw error;
    return Response.json({ code: "NO_CONNECTION" }, { status: 503 });
  }
};

// Browser-side auth calls (sign in, sign up, sign out, organizations, ...). Client Components
// import this; server code uses `auth` from ./server or the helpers in ./session instead.
export const authClient = createAuthClient({
  fetchOptions: { customFetchImpl: fetchOrError },
  plugins: [
    magicLinkClient(),
    // The roles (./permissions.ts), so calls that take a role accept every one of them.
    organizationClient(organizationAccess),
    ...clientExtensionPlugins,
    // The extra user fields from ./server.ts (which this file can't import), for typed calls.
    inferAdditionalFields({ user: { locale: { type: "string", required: false } } }),
  ],
});
