import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Unit tests live in a __tests__/ folder beside the code they test. A test that moves (or whose
// code moves) keeps compiling only where TypeScript checks its imports: a vi.mock() path that no
// longer names a module just stops mocking, and the test may still pass against the real thing.

const root = path.resolve(import.meta.dirname, "../..");
const SKIP = new Set(["node_modules", ".next", ".git"]);
const TEST = /\.test\.(ts|tsx|mts)$/;

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return testFiles(full);
    return TEST.test(entry.name) ? [full] : [];
  });
}

const tests = ["src", "scripts"].flatMap((dir) => testFiles(path.join(root, dir)));
const relative = (file: string) => path.relative(root, file).replaceAll("\\", "/");

/** Whether a relative module specifier names a file, as Vite would resolve it. */
function resolves(fromFile: string, specifier: string) {
  const target = path.resolve(path.dirname(fromFile), specifier);
  const candidates = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.tsx"].map(
    (ext) => target + ext,
  );
  // A ".mjs" specifier can name the ".mts" source.
  if (target.endsWith(".mjs")) candidates.push(target.replace(/\.mjs$/, ".mts"));
  return candidates.some((file) => existsSync(file) && statSync(file).isFile());
}

describe("unit test layout", () => {
  it("finds the tests", () => {
    expect(tests.length).toBeGreaterThan(50);
  });

  it("keeps every unit test in a __tests__ folder", () => {
    const outside = tests.map(relative).filter((file) => !file.includes("/__tests__/"));
    expect(outside).toEqual([]);
  });

  it("mocks only modules that exist", () => {
    const MOCK =
      /\bvi\.(?:mock|doMock|unmock|doUnmock|importActual)\(\s*["'](\.{1,2}\/[^"']+)["']/g;
    const broken = tests.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(MOCK)]
        .filter(([, specifier]) => !resolves(file, specifier))
        .map(([, specifier]) => `${relative(file)}: ${specifier}`),
    );
    expect(broken).toEqual([]);
  });
});
