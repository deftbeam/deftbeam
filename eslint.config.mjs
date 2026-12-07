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
      "src/lib/env/schema.ts",
    ],
    use: "plans, entitlements, server or types",
  },
];

// Each vendor library is imported only in its own src/lib/ folder (AGENTS.md, principle 2), so
// swapping it touches one folder. Two scripts need the auth library itself: the auth CLI's config
// and the seed, which hashes passwords as Better Auth does. A package is its name and subpaths
// ("better-auth/plugins"); "@scope/*" is every package of the scope.
const VENDORS = [
  {
    area: "auth",
    packages: ["better-auth", "@better-auth/*"],
    owners: ["src/lib/auth/**", "scripts/auth-schema.config.mts", "scripts/seed.mjs"],
  },
  { area: "billing", packages: ["stripe"], owners: ["src/lib/billing/**"] },
  {
    area: "email",
    packages: ["nodemailer", "resend", "react-email", "@react-email/*"],
    owners: ["src/lib/email/**"],
  },
  { area: "jobs", packages: ["pg-boss"], owners: ["src/lib/jobs/**"] },
];

/** Anchored, so "stripe" doesn't also match this repository's own `@/lib/billing/stripe`. */
function packageRegex(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return name.endsWith("/*") ? `^${name.slice(0, -2)}/` : `^${escaped}(/|$)`;
}

/** The rule refusing the internal/ folders of `internals` and the libraries of `vendors`. */
function refuse(internals, vendors) {
  const patterns = [
    ...internals.map(({ area, use }) => ({
      group: [`@/lib/${area}/internal/*`, `**/${area}/internal/*`],
      message: `${area[0].toUpperCase()}${area.slice(1)}'s internals are for ${area} itself: use ${use} from @/lib/${area} (docs/${area}.md).`,
    })),
    ...vendors.map(({ area, packages }) => ({
      regex: packages.map(packageRegex).join("|"),
      message: `Only src/lib/${area}/ imports ${packages.join(", ")}, so swapping it touches one folder: use what @/lib/${area} offers, or add it there (AGENTS.md, principle 2).`,
    })),
  ];
  return { "no-restricted-imports": ["error", { patterns }] };
}

// Every file pattern some area owns. No file matches two of them.
const OWNED = [...new Set([...INTERNALS, ...VENDORS].flatMap(({ owners }) => owners))];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx,mts,mjs}"],
    ignores: OWNED,
    rules: refuse(INTERNALS, VENDORS),
  },
  // A rule set again replaces the one above, so each owned pattern lists only what it doesn't own.
  ...OWNED.map((pattern) => ({
    files: [pattern],
    rules: refuse(
      INTERNALS.filter(({ owners }) => !owners.includes(pattern)),
      VENDORS.filter(({ owners }) => !owners.includes(pattern)),
    ),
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
