import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Every exported function of a "use server" file is an endpoint anyone can call with any
// arguments, whether or not a page shows its button. These tests read those files and fail when
// one stops checking who's calling, or when a provider's checkout or portal is opened without
// goToProvider() (whose catch brings a refusal back to the page instead of an error page).

/** Calls that check the session (or the operator) before anything else happens. */
const GUARD = /\bawait (?:require[A-Z]\w*|getSession)\(/;

/** Awaited calls that only read the request's language: they reveal and change nothing. */
const LANGUAGE_ONLY = /\bawait (?:getTranslations|getLocale|getFormatter)\(/;

/**
 * Actions that are public on purpose, each with the check that takes the session's place. The
 * check must still be in the function, so a refactor can't drop it quietly.
 */
const PUBLIC_ACTIONS: Record<string, RegExp> = {
  // A demo's "Try it": anyone may start a sandbox, and only while DEMO_MODE is on.
  startDemo: /if \(!env\.DEMO_MODE\) notFound\(\)/,
  // The unsubscribe page's button: the signed token says who and which email type.
  unsubscribeWithToken: /readUnsubscribeToken\(/,
};

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

const files = sourceFiles("src").map((file) => ({
  file: file.replaceAll("\\", "/"),
  text: readFileSync(file, "utf8"),
}));
const serverActionFiles = files.filter(({ text }) => text.startsWith('"use server";'));

/** Each async function's name and body, up to its closing brace at the start of a line. */
function asyncFunctions(text: string) {
  return [...text.matchAll(/^(export )?async function (\w+)[^]*?\n}\n/gm)].map((match) => ({
    exported: Boolean(match[1]),
    name: match[2]!,
    body: match[0],
  }));
}

/**
 * Whether the first awaited call (language reads aside) is a guard, or a function of the same
 * file that starts with one (a feature's `requireAdmin()`, `ownEndpoint()`).
 */
function startsWithGuard(body: string, helpers: Map<string, string>, depth = 0): boolean {
  const first = body
    .split("\n")
    .find((line) => /\bawait\b/.test(line) && !LANGUAGE_ONLY.test(line));
  if (!first) return false;
  if (GUARD.test(first)) return true;
  const helper = helpers.get(/\bawait (\w+)\(/.exec(first)?.[1] ?? "");
  return helper !== undefined && depth < 3 && startsWithGuard(helper, helpers, depth + 1);
}

describe("Server Actions", () => {
  it("finds the action files", () => {
    expect(serverActionFiles.length).toBeGreaterThan(3);
  });

  it("export only async functions (Next.js refuses anything else at run time)", () => {
    for (const { file, text } of serverActionFiles) {
      const others = text
        .split("\n")
        .filter((line) => /^export /.test(line) && !/^export (async function|type) /.test(line));
      expect(others, file).toEqual([]);
    }
  });

  it("check the session before anything else", () => {
    const unguarded: string[] = [];
    for (const { file, text } of serverActionFiles) {
      const functions = asyncFunctions(text);
      const helpers = new Map(functions.map(({ name, body }) => [name, body]));
      for (const { exported, name, body } of functions) {
        if (!exported) continue;
        if (name in PUBLIC_ACTIONS) {
          if (!PUBLIC_ACTIONS[name]!.test(body)) unguarded.push(`${file}: ${name} lost its check`);
          continue;
        }
        // Nothing is read or written for a stranger before the guard.
        if (!startsWithGuard(body, helpers)) unguarded.push(`${file}: ${name}`);
      }
    }
    expect(unguarded).toEqual([]);
  });
});

describe("Server Actions on the active organization", () => {
  /** Safe from a tab showing another organization without the check, each for its own reason. */
  const NAMES_ITS_RECORD: Record<string, string> = {
    updateProject: "the project is looked up in the active organization",
    deleteProject: "the project is looked up in the active organization",
    confirmCheckout: "the checkout's own organization is compared",
    openInvitationAs: "the email is looked up in the active organization's inbox",
  };

  it("check which organization the page showed", () => {
    const unchecked: string[] = [];
    const found = new Set<string>();
    for (const { file, text } of serverActionFiles) {
      const functions = asyncFunctions(text);
      // With the bodies of the same file's helpers it calls, and theirs: the guard may be in one.
      const whole = (body: string, seen = new Set<string>()): string =>
        functions.reduce((all, { name, body: helper }) => {
          if (seen.has(name) || !body.includes(`await ${name}(`)) return all;
          seen.add(name);
          return all + whole(helper, seen);
        }, body);
      for (const { exported, name, body } of functions) {
        if (!exported || !/\brequire(?:Org|Permission)\(/.test(whole(body))) continue;
        found.add(name);
        if (!(name in NAMES_ITS_RECORD) && !whole(body).includes("isStaleTab(")) {
          unchecked.push(`${file}: ${name}`);
        }
      }
    }
    expect(unchecked).toEqual([]);
    expect(Object.keys(NAMES_ITS_RECORD).filter((name) => !found.has(name))).toEqual([]);
  });
});

describe("the payment provider's pages", () => {
  it("open only through goToProvider()", () => {
    const direct: string[] = [];
    for (const { file, text } of files) {
      if (file.startsWith("src/lib/billing/")) continue; // the providers themselves
      const lines = text.split("\n");
      lines.forEach((line, index) => {
        if (!/\.(createCheckout|createPortal|createPurchaseCheckout)\(/.test(line)) return;
        // The provider call is the callback goToProvider() runs: within the few lines above.
        const above = lines.slice(Math.max(0, index - 4), index + 1).join("\n");
        if (!above.includes("goToProvider(")) direct.push(`${file}:${index + 1}`);
      });
    }
    expect(direct).toEqual([]);
  });
});
