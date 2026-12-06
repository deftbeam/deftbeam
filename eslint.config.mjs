import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Billing's internals are for billing itself, its own pages and actions,
  // `pnpm billing:setup` and the environment check (which validates the sales price variables);
  // features use plans.ts, entitlements.ts, server.ts and types.ts (docs/billing.md, "Using
  // billing from a feature").
  {
    files: ["**/*.{ts,tsx,mts}"],
    ignores: [
      "src/lib/billing/**",
      "src/features/billing/**",
      "src/app/**/settings/billing/**",
      "scripts/billing-setup.mts",
      "src/lib/env-schema.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/billing/internal/*", "**/billing/internal/*"],
              message:
                "Billing's internals are for billing itself: use plans, entitlements, server or types from @/lib/billing (docs/billing.md).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Coding agents' isolated copies of the repository (git worktrees), each linted on its own.
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;
