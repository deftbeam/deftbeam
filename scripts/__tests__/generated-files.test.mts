import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// A script that writes a file `pnpm check` reads formats it too: otherwise the first check after
// running it fails on Prettier, for a file nobody edited by hand.

const root = path.resolve(import.meta.dirname, "../..");
const { scripts } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
  scripts: Record<string, string>;
};

describe("scripts that generate source files", () => {
  it("auth:generate formats the schema it writes", () => {
    const script = scripts["auth:generate"];
    const output = script.match(/--output (\S+)/)?.[1];
    expect(output).toBe("src/lib/db/auth-schema.ts");
    expect(script).toMatch(new RegExp(`--output ${output} .*&& prettier --write ${output}$`));
  });
});
