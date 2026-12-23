// Schema-only Better Auth config, read by `pnpm auth:generate` to write src/lib/db/auth-schema.ts.
//
// Why a separate file: the CLI cannot load src/lib/auth/server.ts, because that imports the
// database client and env, which are guarded with `server-only`. So this file repeats only the
// options that change the DATABASE SCHEMA. Keep it in sync with server.ts: when you add a plugin
// or a user field there, add it here too, then run `pnpm auth:generate && pnpm db:generate`.
// Callbacks (email sending etc.) don't affect the schema, so they are stubs here.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink, organization } from "better-auth/plugins";

export const auth = betterAuth({
  database: drizzleAdapter({}, { provider: "pg" }),
  emailAndPassword: { enabled: true },
  user: { additionalFields: { locale: { type: "string", required: false } } },
  plugins: [
    magicLink({ sendMagicLink: async () => {} }),
    organization(),
    // One membership per person and organization. Better Auth checks that before it writes but
    // declares no index for it, so two requests at once could both add the same person. Only the
    // database needs to know, so server.ts has no counterpart.
    {
      id: "one-membership",
      schema: {
        member: { fields: {}, indexes: [{ fields: ["organizationId", "userId"], unique: true }] },
      },
    },
  ],
});
