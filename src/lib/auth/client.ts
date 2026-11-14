import {
  inferAdditionalFields,
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { clientExtensionPlugins } from "./client-extensions";
import { organizationAccess } from "./permissions";

// Browser-side auth calls (sign in, sign up, sign out, organizations, ...). Client Components
// import this; server code uses `auth` from ./server or the helpers in ./session instead.
export const authClient = createAuthClient({
  plugins: [
    magicLinkClient(),
    // The roles (./permissions.ts), so calls that take a role accept every one of them.
    organizationClient(organizationAccess),
    ...clientExtensionPlugins,
    // The extra user fields from ./server.ts (which this file can't import), for typed calls.
    inferAdditionalFields({ user: { locale: { type: "string", required: false } } }),
  ],
});
