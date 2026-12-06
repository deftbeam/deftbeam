import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// A folder's internal/ is for that folder and the files listed with it; everything else uses the
// files on top (docs/<area>.md, "Using <area> from a feature"). Billing's own pages and actions,
// `pnpm billing:setup` and the environment check (it validates the sales price variables) are
// billing's too.
const INTERNALS = [
  {
    area: "auth",
    owners: ["src/lib/auth/**"],
    use: "session, organization, permissions, roles or client",
  },
  {
    area: "billing",
    owners: [
      "src/lib/billing/**",
      "src/features/billing/**",
      "src/app/**/settings/billing/**",
      "scripts/billing-setup.mts",
      "src/lib/env-schema.ts",
    ],
    use: "plans, entitlements, server or types",
  },
];

/** The rule refusing the internal/ folders of these areas. */
function refuseInternals(areas) {
  const patterns = areas.map(({ area, use }) => ({
    group: [`@/lib/${area}/internal/*`, `**/${area}/internal/*`],
    message: `${area[0].toUpperCase()}${area.slice(1)}'s internals are for ${area} itself: use ${use} from @/lib/${area} (docs/${area}.md).`,
  }));
  return { "no-restricted-imports": ["error", { patterns }] };
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx,mts}"],
    ignores: INTERNALS.flatMap(({ owners }) => owners),
    rules: refuseInternals(INTERNALS),
  },
  // A rule set again replaces the one above, so each area's files list the other areas only.
  ...INTERNALS.map((own) => ({
    files: own.owners,
    rules: refuseInternals(INTERNALS.filter((other) => other !== own)),
  })),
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
