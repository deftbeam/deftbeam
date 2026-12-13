// Creates a new org-owned feature by copying an existing one, the Projects example unless
// `--from` names another: `pnpm new:feature reports`. Copies its table, queries, actions, pages
// and end-to-end test under the new name, adds the route to the signed-in routes and the
// sidebar, and gives it a plan limit.
//
// `--replace projects` turns the template itself into the new feature instead: Projects becomes
// your first real feature, the code that used it (the dashboard, the seed data, the billing
// pages, other areas' tests) follows the rename, and `--from <your feature>` copies it later.
//
// A new feature's page fails ("relation does not exist") until its table exists, so in a
// terminal the generator also creates it: `pnpm db:generate`, then `pnpm db:migrate`. Without one
// (an AI agent) it leaves that for later, because changing the columns after generating makes
// drizzle-kit ask whether a column was renamed, a question only a terminal can answer.
// `--migrate` / `--no-migrate` override that. `--replace` never does it: its rename needs that
// question answered.
//
// Before writing anything it checks that the working tree is committed (`--force` skips only
// that check) and that nothing the feature adds is already there, and reports every conflict at
// once (./new-feature-checks.mts). So a run either writes all of its files or none, and an
// uncommitted run is undone with `git checkout -- . && git clean -fd`.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import {
  addEventTypes,
  addOrganizationExporter,
  addTableExport,
  addFeatureMessages,
  addPlanLimit,
  EXAMPLE,
  exportedNames,
  featureNames,
  insertAfterLine,
  renamedTable,
  renameFeature,
  renameMessages,
  renameReferences,
  renameSpec,
  type FeatureNames,
} from "./feature-names.mjs";
import { gitStatus, preflight, UNDO } from "./new-feature-checks.mjs";
import { mergeMessages, type Messages } from "../src/i18n/messages";
import { routing } from "../src/i18n/routing";

const SCHEMA = "src/lib/db/app-schema.ts";
const MESSAGES = "src/i18n/messages";
const CODE = ["*.ts", "*.tsx", "*.mts", "*.mjs", "*.js"];
/** This generator's own files, which name the example on purpose. */
const GENERATOR = [
  "scripts/new-feature.mts",
  "scripts/feature-names.mts",
  "scripts/__tests__/feature-names.test.mts",
  "scripts/new-feature-checks.mts",
  "scripts/__tests__/new-feature-checks.test.mts",
];
/** Files that exist for the template's sake, renamed whole when it's replaced. */
const ABOUT_THE_TEMPLATE = [
  SCHEMA,
  "src/config/plans.ts",
  "scripts/seed.mjs",
  "scripts/seed-volume.mjs",
  "scripts/__tests__/seed-volume.test.mts",
];

function exit(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function filesIn(target: string): string[] {
  if (!statSync(target).isDirectory()) return [target];
  return readdirSync(target).flatMap((entry) => filesIn(path.join(target, entry)));
}

function tracked(...patterns: string[]): string[] {
  const result = spawnSync("git", ["ls-files", "--", ...patterns], { encoding: "utf8" });
  if (result.status !== 0) exit("--replace needs a git repository (it lists the files to update).");
  return result.stdout.split("\n").filter(Boolean);
}

/** Deletes a file, then each folder above it that it leaves empty. */
function removeWithEmptyFolders(file: string) {
  rmSync(file);
  for (let folder = path.dirname(file); folder !== "."; folder = path.dirname(folder)) {
    if (readdirSync(folder).length > 0) break;
    rmSync(folder, { recursive: true });
  }
}

/** The project's own messages file of a language, where generated features' text goes. */
function appMessages(locale: string): string {
  return `${MESSAGES}/${locale}/app.json`;
}

/** Every message of a language: all its files, merged as the app loads them. */
function languageMessages(locale: string): Messages {
  const folder = path.join(MESSAGES, locale);
  const files = readdirSync(folder).filter((file) => file.endsWith(".json"));
  return mergeMessages(
    files.map((file) => JSON.parse(readFileSync(path.join(folder, file), "utf8")) as Messages),
  );
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  allowNegative: true,
  options: {
    singular: { type: "string" },
    from: { type: "string" },
    replace: { type: "string" },
    migrate: { type: "boolean" },
    force: { type: "boolean" },
  },
});
if (positionals.length !== 1) {
  exit(
    "Usage: pnpm new:feature <plural name> [--singular <name>] [--from <feature> | --replace <feature>] [--migrate | --no-migrate] [--force]\n" +
      "  e.g. pnpm new:feature reports, or pnpm new:feature invoices --replace projects",
  );
}
if (values.from && values.replace && values.from !== values.replace) {
  exit("--replace already names the template; leave out --from.");
}
if (values.replace && values.migrate) {
  exit("--replace renames a table: run pnpm db:generate yourself to answer its rename question.");
}

let names: FeatureNames;
let from: FeatureNames;
try {
  names = featureNames(positionals[0], values.singular);
  const template = values.replace ?? values.from;
  from = template ? featureNames(template) : EXAMPLE;
} catch (error) {
  exit(error instanceof Error ? error.message : String(error));
}
const { plural, singular } = names;
const replacing = values.replace !== undefined;
const Template = from.plural[0].toUpperCase() + from.plural.slice(1);
const rename = (text: string) => renameFeature(text, names, from);

const TEMPLATES = [
  `src/features/${from.plural}`,
  `src/app/[locale]/(app)/${from.plural}`,
  `e2e/${from.plural}.spec.ts`,
];
const missing = [...TEMPLATES, SCHEMA].filter((template) => !existsSync(template));
if (missing.length > 0) {
  exit(
    `${Template} is the template, and these are missing: ${missing.join(", ")}.\n` +
      (from === EXAMPLE
        ? "  Restore them from git, or copy a feature of your own with --from <its plural name>."
        : "  Name a feature with its folder in src/features, its pages and its e2e spec."),
  );
}
if (plural === from.plural) exit(`The new name is the template's own, "${from.plural}".`);
if (!replacing) {
  for (const locale of readdirSync(MESSAGES)) {
    if (!existsSync(appMessages(locale))) {
      exit(
        `${appMessages(locale)} is missing. Create it containing {} (your features' text goes there),\n` +
          `  and keep "app" in MESSAGE_AREAS and AppMessages in src/i18n/messages.ts.`,
      );
    }
  }
}

const created: string[] = [];
const edited: string[] = [];
const manual: string[] = [];
const templateFiles = TEMPLATES.flatMap(filesIn).map((file) => file.replaceAll("\\", "/"));
// With --replace, other code named after the template (a folder or file such as an API route's
// api/v1/projects/) exists only for it, so it moves and is renamed whole, like the template.
const namedAfter = new RegExp(`(^|/)${from.plural}(?=/|\\.\\w+$)`);
const companions = replacing
  ? tracked(...CODE).filter(
      (file) =>
        namedAfter.test(file) &&
        existsSync(file) &&
        !templateFiles.includes(file) &&
        !GENERATOR.includes(file) &&
        !file.startsWith("drizzle/"),
    )
  : [];
/** The folders and files the companions moved out of, up to the template's name. */
const movedPaths = [
  ...new Set(
    companions.map((file) => {
      const match = namedAfter.exec(file)!;
      return file.slice(0, match.index + match[0].length);
    }),
  ),
];
// Every check before the first write, every problem reported at once: a run that stops here has
// changed nothing.
const status = gitStatus(".");
const problems = preflight({
  root: ".",
  plural,
  singular,
  locales: routing.locales,
  targets: [...templateFiles, ...companions].map(rename),
  status,
  force: values.force ?? false,
});
if (problems) exit(problems);

// Read before anything moves: the names code elsewhere imports from the template.
const identifiers = [
  ...new Set(
    [...templateFiles, ...companions].flatMap((file) =>
      exportedNames(readFileSync(file, "utf8"), from),
    ),
  ),
];

for (const file of [...templateFiles, ...companions]) {
  const target = rename(file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, rename(readFileSync(file, "utf8")));
  created.push(target);
}

function edit(file: string, change: (text: string) => string | undefined, fallback?: string) {
  const text = readFileSync(file, "utf8");
  const result = change(text);
  if (result === undefined) {
    if (fallback) manual.push(fallback);
    return;
  }
  if (result === text) return;
  writeFileSync(file, result);
  edited.push(file);
}

if (replacing) {
  for (const template of TEMPLATES) rmSync(template, { recursive: true, force: true });
  for (const file of companions) removeWithEmptyFolders(file);
  for (const file of ABOUT_THE_TEMPLATE.filter((file) => existsSync(file))) edit(file, rename);
  const skip = new Set([
    ...GENERATOR,
    ...ABOUT_THE_TEMPLATE,
    ...templateFiles,
    ...companions,
    ...created,
  ]);
  const walksThrough = new RegExp(`/${from.plural}\\b|features/${from.plural}\\b`);
  for (const file of tracked(...CODE)) {
    if (skip.has(file) || file.startsWith("drizzle/") || !existsSync(file)) continue;
    const isSpec = /^e2e[^/]*\//.test(file);
    edit(file, (text) =>
      isSpec && walksThrough.test(text)
        ? renameSpec(text, names, from)
        : renameReferences(text, names, identifiers, from),
    );
  }
  for (const locale of readdirSync(MESSAGES)) {
    for (const area of readdirSync(path.join(MESSAGES, locale))) {
      const file = `${MESSAGES}/${locale}/${area}`;
      edit(file, (text) =>
        new RegExp(from.singular, "i").test(text)
          ? renameMessages(text, names, locale === routing.defaultLocale, from)
          : undefined,
      );
    }
  }
  // Documentation keeps its words; only the paths it names follow the move.
  const paths = new RegExp(`(features/|e2e/|\\(app\\)/)${from.plural}\\b`, "g");
  const moved = movedPaths.map((old) => {
    const escaped = old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return [new RegExp(`${escaped}(?![\\w-])`, "g"), rename(old)] as const;
  });
  for (const file of tracked("*.md").filter((file) => file !== "CHANGELOG.md")) {
    edit(file, (text) =>
      moved.reduce(
        (result, [old, renamed]) => result.replace(old, renamed),
        text.replace(paths, (_, head: string) => `${head}${plural}`),
      ),
    );
  }
} else {
  edit(
    SCHEMA,
    (text) => {
      const table = renamedTable(text, names, from);
      return table && `${text.trimEnd()}\n\n${table}`;
    },
    `Add a "${singular}" table to ${SCHEMA}, with an organizationId column like "${from.singular}".`,
  );
  edit(
    "src/lib/routes.ts",
    (text) => insertAfterLine(text, new RegExp(`^\\s*"${from.plural}",$`), `"${plural}",`),
    `Add "${plural}" to SIGNED_IN_ROUTES in src/lib/routes.ts.`,
  );
  edit(
    "src/config/navigation.ts",
    (text) => {
      const anchor = new RegExp(`^\\s*\\{ href: "/${from.plural}",.*\\},?$`);
      const line = text.split("\n").find((candidate) => anchor.test(candidate));
      return line && insertAfterLine(text, anchor, rename(line.trim()));
    },
    `Add /${plural} to NAV in src/config/navigation.ts.`,
  );
  // One folder per language. The template's text may be in any of its files (the kit's core.json,
  // or app.json for a feature of your own); the copy goes in app.json, which updates never touch.
  for (const locale of readdirSync(MESSAGES)) {
    edit(
      appMessages(locale),
      (text) => addFeatureMessages(text, languageMessages(locale), names, from),
      `Add a "${plural}" namespace and shell.nav.${plural} to ${appMessages(locale)}.`,
    );
  }
  edit(
    "src/lib/data-export/tables.ts",
    (text) => addTableExport(text, names, from),
    `Decide the "${singular}" table for the data exports in src/lib/data-export/tables.ts, like "${from.singular}".`,
  );
  edit(
    "src/features/extensions.ts",
    (text) => addOrganizationExporter(text, names, from),
    `Add ${singular}Export from src/features/${plural}/export.ts to organizationExporters in src/features/extensions.ts.`,
  );
  edit(
    "src/lib/events/types.ts",
    (text) => addEventTypes(text, names, from),
    `Add "${singular}.created" and "${singular}.deleted" to EVENT_TYPES, and "${singular}" to the target types, in src/lib/events/types.ts.`,
  );
  edit(
    "src/config/plans.ts",
    (text) => addPlanLimit(text, names, from),
    `Add a "${plural}" limit to Limits and to every plan in src/config/plans.ts.`,
  );
}

// Longer names can push lines past the print width; let Prettier settle them.
spawnSync("pnpm", ["exec", "prettier", "--write", "--log-level", "warn", ...created, ...edited], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

/**
 * How to take this run back before committing it. `git checkout` and `git clean` discard every
 * uncommitted change, so when --force ran on top of some, they'd go too: then only a warning.
 */
function undoSteps(tableCreated: boolean): string {
  const lines: string[] =
    status === undefined
      ? []
      : status.trim()
        ? [
            `Undo: this ran on top of uncommitted changes (--force), so ${UNDO}`,
            "  would discard those too. Take this run's files back by hand (git status lists them).",
          ]
        : [
            `Undo this run, before you commit it: ${UNDO}`,
            "  (it discards every uncommitted change, untracked files included).",
          ];
  // Outside git too: the database keeps the table whatever happens to the files.
  if (tableCreated) {
    lines.push(
      `  The "${singular}" table stays in the database: drop it and its migration's record, or reset`,
      `  the local database. In SQL: DROP TABLE "${singular}"; DELETE FROM drizzle.__drizzle_migrations`,
      "  WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations); Left there, that record makes",
      "  pnpm db:migrate skip any migration dated before it.",
    );
  }
  return lines.length > 0 ? `${lines.map((line) => `  ${line}`).join("\n")}\n` : "";
}

/** Runs a package script with its output shown; true when it succeeded. */
function run(script: string, ...args: string[]): boolean {
  const result = spawnSync("pnpm", [script, ...args], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

/**
 * The table's state once the generator is done: created (migration generated and applied),
 * generated (the database didn't take it), failed (generating it failed), or left (not
 * attempted).
 */
let table: { state: "created" | "generated"; migration: string } | { state: "failed" | "left" } = {
  state: "left",
};
const migrate = values.migrate ?? Boolean(process.stdin.isTTY);
if (!replacing && migrate && edited.includes(SCHEMA)) {
  const sqlFiles = () =>
    new Set(
      existsSync("drizzle") ? readdirSync("drizzle").filter((file) => file.endsWith(".sql")) : [],
    );
  const before = sqlFiles();
  console.log(`\nCreating the "${singular}" table:`);
  if (run("db:generate", "--name", `create_${plural}`)) {
    const migration = [...sqlFiles()].find((file) => !before.has(file)) ?? "";
    table = { state: run("db:migrate") ? "created" : "generated", migration };
  } else {
    table = { state: "failed" };
  }
}

const verb = replacing ? `Turned ${Template} into` : "Created";
console.log(`\n✔ ${verb} the "${plural}" feature${replacing ? "" : ` from ${Template}`}:\n`);
for (const file of created) console.log(`  + ${file}`);
if (replacing) for (const gone of [...TEMPLATES, ...companions]) console.log(`  - ${gone}`);
for (const file of edited) console.log(`  ~ ${file}`);
if (manual.length > 0) {
  console.log(`\nThese couldn't be done automatically (the ${Template} lines they copy are gone):`);
  for (const step of manual) console.log(`  - ${step}`);
}

if (replacing) {
  // Words the rename leaves to a person: texts that still say "project" in pages and
  // components, and the other languages' messages, which need translating.
  const word = new RegExp(`\\b(${from.plural}|${from.singular})\\b`, "gi");
  const wordy = tracked("src/app", "src/features", "src/components", MESSAGES)
    .filter((file) => existsSync(file))
    .map((file) => {
      // Placeholders such as {projects} keep their names on purpose: code fills them in.
      const text = readFileSync(file, "utf8").replace(/\{\w+\}/g, "");
      return [file, text.match(word)?.length ?? 0] as const;
    })
    .filter(([, count]) => count > 0);
  console.log(`
Next:
  1. Create the table: pnpm db:generate (when it asks, say "${singular}" was renamed from
     "${from.singular}" to keep existing rows), then pnpm db:migrate. Until then /${plural}
     and the dashboard fail with 'relation "${singular}" does not exist'.
  2. Make it yours: the columns in ${SCHEMA} and src/features/${plural}/schemas.ts, the form in
     src/features/${plural}/components/, the pages in src/app/[locale]/(app)/${plural}/, and the
     "${plural}" limit in src/config/plans.ts`);
  if (wordy.length > 0) {
    console.log(`  3. Reword or translate what still says "${from.singular}" (the other languages'
     messages are still about ${from.plural}):`);
    for (const [file, count] of wordy) console.log(`       ${file} (${count})`);
  }
  console.log(`  ${wordy.length > 0 ? 4 : 3}. Check it: pnpm check, then pnpm test:e2e
  README, AGENTS.md and docs/ still describe ${Template} as the example; the paths they name now
  point at ${plural}. Copy this feature later with pnpm new:feature <name> --from ${plural}.
${undoSteps(false)}`);
} else {
  const migration = "migration" in table && table.migration ? ` (drizzle/${table.migration})` : "";
  const afterColumns = `After changing the columns (step 2): pnpm db:generate (if you
     renamed a column, answer its question), then pnpm db:migrate.`;
  const tableStep = {
    created: `The "${singular}" table exists${migration}, with the ${Template} columns,
     so /${plural} works now. ${afterColumns}`,
    generated: `Create the table: the migration is generated${migration}, but pnpm db:migrate
     failed (its error is above; if the database isn't running, pnpm db:up). Fix that, then
     pnpm db:migrate. Until then /${plural} fails with 'relation "${singular}" does not exist'.
     ${afterColumns}`,
    failed: `Create the table: pnpm db:generate failed (its error is above, often a missing or
     invalid .env), so there's no table yet and /${plural} fails with 'relation "${singular}"
     does not exist'. Fix that, then pnpm db:generate and pnpm db:migrate.`,
    left: `Create the table: until you do, /${plural} fails with 'relation "${singular}" does not
     exist'. Change the columns first (step 2), then pnpm db:generate and pnpm db:migrate: one
     migration with the final columns. (In a terminal, pnpm new:feature does this itself.)`,
  }[table.state];
  console.log(`
Next:
  1. ${tableStep}
  2. Make it yours: the columns in ${SCHEMA} and src/features/${plural}/schemas.ts, the
     form in src/features/${plural}/components/, the pages in src/app/[locale]/(app)/${plural}/,
     who may delete, the sidebar icon, and the "${plural}" limit in src/config/plans.ts (to
     show it on the pricing cards, add a line to \`highlights\` in
     src/features/billing/components/pricing-plans.tsx)
  3. Translate: the "${plural}" messages in src/i18n/messages/<language>/app.json (other than
     ${routing.defaultLocale}) are copies of the ${Template} text in that language, still about ${from.plural}
  4. Check it: pnpm check, then pnpm test:e2e (e2e/${plural}.spec.ts includes the
     "another organization's record is not found" test)
  An AI coding agent can follow .agents/skills/new-feature/SKILL.md for all of this.
${undoSteps(table.state === "created")}`);
}
