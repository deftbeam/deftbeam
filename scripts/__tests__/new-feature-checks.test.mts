import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { findConflicts, preflight, uncommittedChanges, UNDO } from "../new-feature-checks.mjs";

const repo = path.resolve(import.meta.dirname, "../..");
const folders: string[] = [];

/** A throwaway project folder holding `files` (path to content). */
function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "new-feature-"));
  folders.push(root);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

/** Every file under `root` but .git, with its content: what a run must leave as it was. */
function snapshot(root: string, folder = ""): Record<string, string> {
  return Object.fromEntries(
    readdirSync(path.join(root, folder), { withFileTypes: true })
      .filter((entry) => entry.name !== ".git")
      .flatMap((entry) => {
        const file = folder ? `${folder}/${entry.name}` : entry.name;
        return entry.isDirectory()
          ? Object.entries(snapshot(root, file))
          : [[file, readFileSync(path.join(root, file), "utf8")]];
      }),
  );
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const TEMPLATE = {
  "src/features/projects/actions.ts": "export const createProject = 1;\n",
  "src/app/[locale]/(app)/projects/page.tsx": "export default function Page() {}\n",
  "e2e/projects.spec.ts": "// projects\n",
  "src/lib/db/app-schema.ts": 'export const project = pgTable(\n  "project",\n  {},\n);\n',
  "src/i18n/messages/en/app.json": "{}\n",
  "src/i18n/messages/zh/app.json": "{}\n",
};

/** The template with "reports" already in the way four times over, in four kinds of place. */
const TAKEN = {
  ...TEMPLATE,
  "src/app/[locale]/(app)/reports/page.tsx": "export default function Page() {}\n",
  "src/lib/db/reports-schema.ts": "export const report = pgTable();\n",
  "src/i18n/messages/zh/app.json": '{ "reports": { "title": "报告" } }\n',
  "e2e/reports.spec.ts": "// someone's own test\n",
};

const TARGETS = [
  "src/features/reports/actions.ts",
  "src/app/[locale]/(app)/reports/page.tsx",
  "e2e/reports.spec.ts",
];

const options = (root: string) => ({
  root,
  plural: "reports",
  singular: "report",
  locales: ["en", "zh"],
  targets: TARGETS,
});

describe("findConflicts", () => {
  it("finds every conflict at once, with its path, and writes nothing", () => {
    const root = project(TAKEN);
    const before = snapshot(root);
    expect(findConflicts(options(root))).toEqual([
      { path: "src/app/[locale]/(app)/reports", reason: "already serves /reports" },
      {
        path: "src/lib/db/reports-schema.ts",
        reason: 'already defines "report" (pick another name, or another --singular)',
      },
      {
        path: "src/i18n/messages/zh/app.json",
        reason: 'already has a "reports" message namespace',
      },
      { path: "src/app/[locale]/(app)/reports/page.tsx", reason: "already exists" },
      { path: "e2e/reports.spec.ts", reason: "already exists" },
    ]);
    expect(snapshot(root)).toEqual(before);
  });

  it("finds nothing when the name is free", () => {
    expect(findConflicts(options(project(TEMPLATE)))).toEqual([]);
  });

  it("finds a folder where a file goes, and a file where a folder goes", () => {
    const root = project({
      ...TEMPLATE,
      "e2e/reports.spec.ts/notes.md": "a folder, not a spec\n",
      "src/features/reports": "a file, not a folder\n",
    });
    expect(findConflicts(options(root))).toEqual([
      {
        path: "src/features/reports/actions.ts",
        reason: "can't be written: src/features/reports is a file",
      },
      { path: "e2e/reports.spec.ts", reason: "already exists" },
    ]);
  });

  it("finds a route inside nested route groups", () => {
    const root = project({
      ...TEMPLATE,
      "src/app/[locale]/(app)/(billing)/reports/page.tsx": "export default function Page() {}\n",
    });
    expect(findConflicts({ ...options(root), targets: [] })).toEqual([
      { path: "src/app/[locale]/(app)/(billing)/reports", reason: "already serves /reports" },
    ]);
  });

  it("counts a language prefix as a route", () => {
    const conflicts = findConflicts({ ...options(project(TEMPLATE)), plural: "zh", targets: [] });
    expect(conflicts).toEqual([{ path: "src/i18n/routing.ts", reason: "already serves /zh" }]);
  });
});

describe("uncommittedChanges", () => {
  it("lists the changes, how to commit and how to undo", () => {
    const message = uncommittedChanges(" M src/config/plans.ts\n?? notes.md\n", false);
    expect(message).toContain("M src/config/plans.ts");
    expect(message).toContain("?? notes.md");
    expect(message).toContain("Commit or stash them first");
    expect(message).toContain(UNDO);
  });

  it("passes a clean tree, a folder outside git, and --force", () => {
    expect(uncommittedChanges("", false)).toBeUndefined();
    expect(uncommittedChanges(undefined, false)).toBeUndefined();
    expect(uncommittedChanges(" M src/config/plans.ts\n", true)).toBeUndefined();
  });
});

describe("preflight", () => {
  it("reports uncommitted changes and every conflict together", () => {
    const message = preflight({
      ...options(project(TAKEN)),
      status: "?? notes.md\n",
      force: false,
    });
    expect(message).toMatch(/^Nothing was written:\n {2}1\. There are uncommitted changes/);
    expect(message).toContain('2. "reports" is already taken, in 5 places:');
    expect(message).toContain(UNDO);
  });

  it("asks to fix a messages file that isn't JSON, apart from the conflicts", () => {
    const root = project({ ...TEMPLATE, "src/i18n/messages/zh/app.json": "{ broken" });
    const message = preflight({ ...options(root), status: "", force: false });
    expect(message).toContain("These messages files aren't valid JSON; fix them first:");
    expect(message).toContain("src/i18n/messages/zh/app.json");
    expect(message).not.toContain("already taken");
  });

  it("lets --force past uncommitted changes only, never past a conflict", () => {
    const root = project(TAKEN);
    const message = preflight({ ...options(root), status: "?? notes.md\n", force: true });
    expect(message).not.toContain("uncommitted changes (git status)");
    expect(message).toContain('"reports" is already taken, in 5 places:');
    expect(preflight({ ...options(project(TEMPLATE)), status: "?? a\n", force: true })).toBe(
      undefined,
    );
  });
});

// The generator itself, in a git repository of its own: the checks are wired in before the first
// write, and --force is a known option that still stops at conflicts.
describe("pnpm new:feature", () => {
  const generate = (root: string, ...args: string[]) =>
    spawnSync(
      process.execPath,
      [
        path.join(repo, "node_modules/tsx/dist/cli.mjs"),
        path.join(repo, "scripts/new-feature.mts"),
        "reports",
        "--no-migrate",
        ...args,
      ],
      { cwd: root, encoding: "utf8" },
    );

  function repository(files: Record<string, string>): string {
    const root = project(files);
    expect(spawnSync("git", ["init", "--quiet"], { cwd: root }).status).toBe(0);
    return root;
  }

  it("stops before writing when files are uncommitted, and says so with the conflicts", () => {
    const root = repository(TAKEN);
    const before = snapshot(root);
    const run = generate(root);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("There are uncommitted changes");
    expect(run.stderr).toContain("e2e/reports.spec.ts");
    expect(snapshot(root)).toEqual(before);
  }, 30_000);

  it("stops on uncommitted changes alone, when the name is free", () => {
    const root = repository(TEMPLATE);
    const before = snapshot(root);
    const run = generate(root);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("There are uncommitted changes");
    expect(run.stderr).not.toContain("already taken");
    expect(snapshot(root)).toEqual(before);
  }, 30_000);

  it("checks before --replace moves anything too", () => {
    const root = repository(TAKEN);
    const before = snapshot(root);
    const run = generate(root, "--replace", "projects", "--force");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('"reports" is already taken');
    expect(snapshot(root)).toEqual(before);
  }, 30_000);

  it("with --force, still stops at every conflict and writes nothing", () => {
    const root = repository(TAKEN);
    const before = snapshot(root);
    const run = generate(root, "--force");
    expect(run.status).toBe(1);
    expect(run.stderr).not.toContain("There are uncommitted changes");
    for (const conflict of [
      "src/app/[locale]/(app)/reports ",
      "src/lib/db/reports-schema.ts",
      "src/i18n/messages/zh/app.json",
      "e2e/reports.spec.ts",
    ]) {
      expect(run.stderr).toContain(conflict);
    }
    expect(snapshot(root)).toEqual(before);
  }, 30_000);
});
