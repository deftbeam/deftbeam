import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Every exported function of a "use server" file is an endpoint anyone can call with any
// arguments, whether or not a page shows its button. These tests read those files and fail when
// one stops checking who's calling, or when a provider's checkout or portal is opened without
// goToProvider() (whose catch brings a refusal back to the page instead of an error page).

/** Calls that check the session (or the operator) before anything else happens. */
const GUARD = /^(?:const .+ = |)await (?:require[A-Z]\w*|getSession)\(/;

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

/** Each exported function's name and body, up to its closing brace at the start of a line. */
function exportedFunctions(text: string) {
  return [...text.matchAll(/^export async function (\w+)[^]*?\n}\n/gm)].map((match) => ({
    name: match[1]!,
    body: match[0],
  }));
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
      for (const { name, body } of exportedFunctions(text)) {
        if (name in PUBLIC_ACTIONS) {
          if (!PUBLIC_ACTIONS[name]!.test(body)) unguarded.push(`${file}: ${name} lost its check`);
          continue;
        }
        // The first awaited call is the guard: nothing is read or written for a stranger.
        const firstAwait = body
          .split("\n")
          .map((line) => line.trim())
          .find((line) => /\bawait\b/.test(line));
        if (!firstAwait || !GUARD.test(firstAwait)) unguarded.push(`${file}: ${name}`);
      }
    }
    expect(unguarded).toEqual([]);
  });

  it("list no public action that no longer exists", () => {
    const exported = new Set(
      serverActionFiles.flatMap(({ text }) => exportedFunctions(text).map(({ name }) => name)),
    );
    for (const name of Object.keys(PUBLIC_ACTIONS)) expect(exported, name).toContain(name);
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
