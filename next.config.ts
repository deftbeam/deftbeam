import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

import { parseEnv } from "./src/lib/env-schema";

// Fail `next dev` and `next build` at startup when the environment is invalid.
// SKIP_ENV_VALIDATION=1 is for image builds whose variables arrive only at runtime.
if (!process.env.SKIP_ENV_VALIDATION) {
  parseEnv(process.env);
}

const nextConfig: NextConfig = {
  // The Dockerfile sets NEXT_OUTPUT=standalone to build a small self-contained server.
  // Elsewhere (Vercel, `pnpm start`) the default output is used.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Points next-intl at the per-request language and messages.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
