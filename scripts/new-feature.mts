// Creates a new org-owned feature by copying the Projects example: `pnpm new:feature reports`.
// Copies its table, queries, actions, pages and end-to-end test under the new name, adds the
// route to the signed-in routes and the sidebar, and gives it a plan limit. Projects is the
// template, so keep src/features/projects until you've generated the features you need.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import {
  addEventTypes,
  addOrganizationExporter,
  addTableExport,
  addFeatureMessages,
  addPlanLimit,
  featureNames,
  insertAfterLine,
  renamedTable,
  renameFeature,
  type FeatureNames,
} from "./feature-names.mjs";
import { routing } from "../src/i18n/routing";

const TEMPLATES = [
  "src/features/projects",
  "src/app/[locale]/(app)/projects",
  "e2e/projects.spec.ts",
];
const SCHEMA = "src/lib/db/app-schema.ts";

function exit(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function filesIn(target: string): string[] {
  if (!statSync(target).isDirectory()) return [target];
  return readdirSync(target).flatMap((entry) => filesIn(path.join(target, entry)));
}

/** First path segments of every route, so a feature can't shadow an existing page. */
function existingRoutes(): Set<string> {
  const routes = new Set<string>(routing.locales);
  for (const root of ["src/app", "src/app/[locale]"]) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith("[")) continue;
      if (!entry.name.startsWith("(")) {
        routes.add(entry.name);
        continue;
      }
      for (const child of readdirSync(path.join(root, entry.name), { withFileTypes: true })) {
        if (child.isDirectory()) routes.add(child.name);
      }
    }
  }
  return routes;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { singular: { type: "string" } },
});
if (positionals.length !== 1) {
  exit("Usage: pnpm new:feature <plural name> [--singular <name>], e.g. pnpm new:feature reports");
}

let names: FeatureNames;
try {
  names = featureNames(positionals[0], values.singular);
} catch (error) {
  exit(error instanceof Error ? error.message : String(error));
}
const { plural, singular } = names;

const missing = [...TEMPLATES, SCHEMA].filter((template) => !existsSync(template));
if (missing.length > 0) {
  exit(
    `The Projects example is the template, and these are missing: ${missing.join(", ")}.\n` +
      "  Restore them from git (or a fresh copy of the kit) to generate features.",
  );
}
if (existingRoutes().has(plural)) exit(`A route /${plural} already exists.`);
const schemaFiles = readdirSync("src/lib/db").filter((file) => file.endsWith(".ts"));
for (const file of schemaFiles) {
  const source = readFileSync(path.join("src/lib/db", file), "utf8");
  if (new RegExp(`export const ${singular}\\b`).test(source)) {
    exit(`src/lib/db/${file} already defines "${singular}"; pick another name or --singular.`);
  }
}

const created: string[] = [];
const edited: string[] = [];
const manual: string[] = [];

for (const file of TEMPLATES.flatMap(filesIn)) {
  const target = renameFeature(file, names);
  if (existsSync(target)) exit(`${target} already exists.`);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, renameFeature(readFileSync(file, "utf8"), names));
  created.push(target);
}

function edit(file: string, change: (text: string) => string | undefined, fallback: string) {
  const result = change(readFileSync(file, "utf8"));
  if (result === undefined) {
    manual.push(fallback);
    return;
  }
  writeFileSync(file, result);
  edited.push(file);
}

edit(
  SCHEMA,
  (text) => {
    const table = renamedTable(text, names);
    return table && `${text.trimEnd()}\n\n${table}`;
  },
  `Add a "${singular}" table to ${SCHEMA}, with an organizationId column like "project".`,
);
edit(
  "src/lib/routes.ts",
  (text) => insertAfterLine(text, /^\s*"projects",$/, `"${plural}",`),
  `Add "${plural}" to SIGNED_IN_ROUTES in src/lib/routes.ts.`,
);
edit(
  "src/features/shell/components/app-sidebar.tsx",
  (text) =>
    insertAfterLine(
      text,
      /^\s*\{ href: "\/projects",/,
      `{ href: "/${plural}", label: "${plural}", icon: FolderKanbanIcon },`,
    ),
  `Add /${plural} to NAV in src/features/shell/components/app-sidebar.tsx.`,
);
// One folder per language; the Projects text being copied is in each one's core.json.
for (const locale of readdirSync("src/i18n/messages")) {
  const file = path.join("src/i18n/messages", locale, "core.json");
  edit(
    file,
    (text) => addFeatureMessages(text, names),
    `Add a "${plural}" namespace and shell.nav.${plural} to ${file.replaceAll("\\", "/")}.`,
  );
}
edit(
  "src/lib/data-export/tables.ts",
  (text) => addTableExport(text, names),
  `Decide the "${singular}" table for the data exports in src/lib/data-export/tables.ts, like "project".`,
);
edit(
  "src/features/extensions.ts",
  (text) => addOrganizationExporter(text, names),
  `Add ${singular}Export from src/features/${plural}/export.ts to organizationExporters in src/features/extensions.ts.`,
);
edit(
  "src/lib/events/types.ts",
  (text) => addEventTypes(text, names),
  `Add "${singular}.created" and "${singular}.deleted" to EVENT_TYPES, and "${singular}" to the target types, in src/lib/events/types.ts.`,
);
edit(
  "src/lib/billing/plans.ts",
  (text) => addPlanLimit(text, names),
  `Add a "${plural}" limit to Limits and to every plan in src/lib/billing/plans.ts.`,
);

// Longer names can push lines past the print width; let Prettier settle them.
spawnSync("pnpm", ["exec", "prettier", "--write", "--log-level", "warn", ...created, ...edited], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

console.log(`\n✔ Created the "${plural}" feature from the Projects example:\n`);
for (const file of created) console.log(`  + ${file}`);
for (const file of edited) console.log(`  ~ ${file}`);
if (manual.length > 0) {
  console.log("\nThese couldn't be done automatically (the Projects lines they copy are gone):");
  for (const step of manual) console.log(`  - ${step}`);
}
console.log(`
Next:
  1. Make it yours: the columns in ${SCHEMA} and src/features/${plural}/schemas.ts, the
     form in src/features/${plural}/components/, the pages in src/app/[locale]/(app)/${plural}/,
     who may delete, the sidebar icon, and the "${plural}" limit in src/lib/billing/plans.ts (to
     show it on the pricing cards, add a line to \`highlights\` in
     src/features/billing/components/pricing-plans.tsx)
  2. Create the table once the columns are final: pnpm db:generate, then pnpm db:migrate
  3. Translate: the "${plural}" messages in src/i18n/messages/<language>/core.json (other than
     en) are copies of the Projects text in that language, still about projects
  4. Check it: pnpm check, then pnpm test:e2e (e2e/${plural}.spec.ts includes the
     "another organization's record is not found" test)
  An AI coding agent can follow .agents/skills/new-feature/SKILL.md for all of this.
`);
