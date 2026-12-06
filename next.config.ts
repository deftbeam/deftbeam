import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

import { DEFAULT_LOCALE, LOCALES } from "./src/i18n/locales";
import { parseEnv } from "./src/lib/env/schema";
import { securityHeaders } from "./src/lib/security/headers";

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
  // No "X-Powered-By: Next.js": it only tells an attacker which framework's flaws to try.
  poweredByHeader: false,
  // On every response; the Content Security Policy is set on pages by src/proxy.ts.
  headers: async () => [
    {
      source: "/:path*",
      headers: securityHeaders({ production: process.env.NODE_ENV === "production" }),
    },
  ],
  // /settings has no page of its own: its first section opens instead, before anything renders.
  redirects: async () =>
    LOCALES.map((locale) => {
      const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
      return {
        source: `${prefix}/settings`,
        destination: `${prefix}/settings/organization`,
        permanent: false,
      };
    }),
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

// Compiles .mdx files (blog posts in src/content/blog) to components; src/mdx-components.tsx sets
// how their elements render. Plain Markdown (CommonMark) plus JSX: no plugins, so it works the
// same with Turbopack and webpack.
const withMDX = createMDX();

export default withNextIntl(withMDX(nextConfig));
