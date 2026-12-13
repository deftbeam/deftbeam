// What `pnpm new:feature` checks before it writes anything: that the working tree is committed,
// and that nothing the new feature would add is already there. Kept apart from the generator, and
// given the project's folder, so the tests can run the checks against a folder of their own
// (__tests__/new-feature-checks.test.mts). Every function here only reads.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Discards every uncommitted change, untracked files included: how to undo a run. */
export const UNDO = "git checkout -- . && git clean -fd";

const MESSAGES = "src/i18n/messages";

/** One thing the new feature would collide with: the file or folder, and what's in the way. */
export type Conflict = { path: string; reason: string };

/** `git status --porcelain` in `root`, or undefined when it isn't a git repository. */
export function gitStatus(root: string): string | undefined {
  const result = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout : undefined;
}

/**
 * The first path segment of every route, with the folder that serves it, so a feature can't
 * shadow an existing page. Language prefixes (`/zh`) count as routes too.
 */
export function existingRoutes(root: string, locales: readonly string[]): Map<string, string> {
  const routes = new Map<string, string>(
    locales.map((locale) => [locale, "src/i18n/routing.ts"] as const),
  );
  const walk = (folder: string) => {
    for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith("[")) continue;
      // A route group like (app), nested or not, adds no segment: its children are the routes.
      if (entry.name.startsWith("(")) walk(`${folder}/${entry.name}`);
      else if (!routes.has(entry.name)) routes.set(entry.name, `${folder}/${entry.name}`);
    }
  };
  for (const base of ["src/app", "src/app/[locale]"]) {
    if (existsSync(path.join(root, base))) walk(base);
  }
  return routes;
}

/**
 * Why `target` can't be written, or undefined: something already at its path (a file or a
 * folder), or a file where one of its folders has to go.
 */
function blocked(root: string, target: string): string | undefined {
  if (existsSync(path.join(root, target))) return "already exists";
  for (
    let folder = path.posix.dirname(target);
    folder !== ".";
    folder = path.posix.dirname(folder)
  ) {
    const full = path.join(root, folder);
    if (existsSync(full) && !statSync(full).isDirectory()) {
      return `can't be written: ${folder} is a file`;
    }
  }
  return undefined;
}

/** Every messages file of every language, as paths relative to `root`. */
function messageFiles(root: string): string[] {
  const folder = path.join(root, MESSAGES);
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((locale) =>
      readdirSync(path.join(folder, locale.name))
        .filter((file) => file.endsWith(".json"))
        .map((file) => `${MESSAGES}/${locale.name}/${file}`),
    );
}

export type ConflictOptions = {
  /** The project's folder. */
  root: string;
  /** The new feature's names. */
  plural: string;
  singular: string;
  /** The languages, which are route prefixes. */
  locales: readonly string[];
  /** Every file the generator would create, relative to `root`. */
  targets: readonly string[];
};

/**
 * Everything already in the new feature's way, all at once, so the generator can stop before it
 * writes a single file: files it would create, a route of the same name, a table definition of
 * the same name in src/lib/db, and a message namespace of the same name in any language.
 */
export function findConflicts({
  root,
  plural,
  singular,
  locales,
  targets,
}: ConflictOptions): Conflict[] {
  const conflicts: Conflict[] = [];
  const route = existingRoutes(root, locales).get(plural);
  if (route) conflicts.push({ path: route, reason: `already serves /${plural}` });

  const db = path.join(root, "src/lib/db");
  const definition = new RegExp(`export const ${singular}\\b`);
  if (existsSync(db)) {
    for (const file of readdirSync(db).filter((name) => name.endsWith(".ts"))) {
      if (definition.test(readFileSync(path.join(db, file), "utf8"))) {
        conflicts.push({
          path: `src/lib/db/${file}`,
          reason: `already defines "${singular}" (pick another name, or another --singular)`,
        });
      }
    }
  }

  for (const file of messageFiles(root)) {
    const messages = readMessages(root, file);
    if (typeof messages === "object" && messages !== null && Object.hasOwn(messages, plural)) {
      conflicts.push({ path: file, reason: `already has a "${plural}" message namespace` });
    }
  }

  for (const target of targets) {
    const reason = blocked(root, target);
    if (reason) conflicts.push({ path: target, reason });
  }
  return conflicts;
}

/** A messages file's content, or undefined when it isn't valid JSON. */
function readMessages(root: string, file: string): unknown {
  try {
    return JSON.parse(readFileSync(path.join(root, file), "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * Messages files that aren't valid JSON: the generator reads every one and adds the feature's text
 * after copying its files, so it checks them before.
 */
export function unreadableMessages(root: string): string[] {
  return messageFiles(root).filter((file) => readMessages(root, file) === undefined);
}

/** What to say about uncommitted changes, or undefined when there are none or `force` is set. */
export function uncommittedChanges(status: string | undefined, force: boolean): string | undefined {
  if (force || !status?.trim()) return undefined;
  const lines = status.trimEnd().split("\n");
  const shown = lines.slice(0, 10).map((line) => `      ${line}`);
  if (lines.length > shown.length) shown.push(`      ... and ${lines.length - shown.length} more`);
  return [
    "There are uncommitted changes (git status):",
    ...shown,
    "    Commit or stash them first, so the new feature is a change of its own: easy to review,",
    `    and to undo before you commit it with: ${UNDO}`,
    "    If they're leftovers you don't want, that same command discards them (every uncommitted",
    "    change, untracked files included). --force generates on top of them; it still overwrites",
    "    nothing.",
  ].join("\n");
}

/**
 * Everything that stops the generator before it writes, as one message (undefined when it may
 * go on): uncommitted changes unless `force`, messages that can't be read, then every conflict. `force` never lets a conflict
 * through: nothing existing is overwritten.
 */
export function preflight(
  options: ConflictOptions & { status: string | undefined; force: boolean },
): string | undefined {
  const problems: string[] = [];
  const dirty = uncommittedChanges(options.status, options.force);
  if (dirty) problems.push(dirty);
  const unreadable = unreadableMessages(options.root);
  if (unreadable.length > 0) {
    problems.push(
      [
        "These messages files aren't valid JSON; fix them first:",
        ...unreadable.map((file) => `      ${file}`),
      ].join("\n"),
    );
  }
  const conflicts = findConflicts(options);
  if (conflicts.length > 0) {
    const width = Math.max(...conflicts.map((conflict) => conflict.path.length));
    problems.push(
      [
        `"${options.plural}" is already taken, in ${conflicts.length} ${conflicts.length === 1 ? "place" : "places"}:`,
        ...conflicts.map(({ path: file, reason }) => `      ${file.padEnd(width)}  ${reason}`),
        "    Pick another name, or move these out of the way. If they're from an earlier",
        "    pnpm new:feature you haven't committed, undo that run (this discards every",
        `    uncommitted change, untracked files included): ${UNDO}`,
      ].join("\n"),
    );
  }
  if (problems.length === 0) return undefined;
  return [
    "Nothing was written:",
    ...problems.map((problem, index) => `  ${index + 1}. ${problem}`),
  ].join("\n");
}
