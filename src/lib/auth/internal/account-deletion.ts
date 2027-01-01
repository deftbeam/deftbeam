import "server-only";

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";

import { isDemoVisitor } from "../demo/sandbox";

/**
 * Deleting an account that has a password takes the password. Better Auth checks it only when it's
 * sent, and otherwise asks for a sign-in within a day, which is meant for accounts without one:
 * whoever found a browser left signed in could delete the account. Last in ../server.ts's plugins,
 * so an extension's own refusal comes first.
 */
export const accountDeletionPlugin = {
  id: "account-deletion",
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path === "/delete-user",
        handler: createAuthMiddleware(async (ctx) => {
          // One that was sent, Better Auth checks itself.
          if (ctx.body?.password) return;
          const session = await getSessionFromCtx(ctx);
          if (!session) return;
          const account = await ctx.context.internalAdapter.findCredentialAccount(session.user.id);
          // A public demo's visitor can't know theirs (../demo/demo.ts).
          if (!account?.password || (await isDemoVisitor(session.user.id))) return;
          throw new APIError("BAD_REQUEST", {
            code: "INVALID_PASSWORD",
            message: "Deleting the account takes its password",
          });
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;
