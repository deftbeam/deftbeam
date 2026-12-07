import path from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// The boundaries in eslint.config.mjs, run through ESLint itself: a vendor library only in its own
// src/lib/ folder, and an area's internal/ only for that area (AGENTS.md, principle 2).

const eslint = new ESLint({ cwd: path.resolve(import.meta.dirname, "../..") });

/** The no-restricted-imports messages for `code` as if it were the file `filePath`. */
async function refusals(code: string, filePath: string) {
  const [result] = await eslint.lintText(`${code}\n`, { filePath });
  return result.messages
    .filter((message) => message.ruleId === "no-restricted-imports")
    .map((message) => message.message);
}

describe("import boundaries", { timeout: 60_000 }, () => {
  it("refuses a vendor library outside its own folder", async () => {
    const feature = "src/features/reports/actions.ts";
    for (const code of [
      'import Stripe from "stripe";',
      'import { betterAuth } from "better-auth";',
      'import { organization } from "better-auth/plugins";',
      'import { PgBoss } from "pg-boss";',
      'import { Resend } from "resend";',
    ]) {
      expect(await refusals(code, feature), code).toEqual([
        expect.stringMatching(/Only src\/lib\/\w+\/ imports /),
      ]);
    }
  });

  it("lets the folder that owns a library import it", async () => {
    expect(await refusals('import Stripe from "stripe";', "src/lib/billing/stripe/x.ts")).toEqual(
      [],
    );
    expect(await refusals('import { PgBoss } from "pg-boss";', "src/lib/jobs/x.ts")).toEqual([]);
    expect(
      await refusals('import { betterAuth } from "better-auth";', "scripts/auth-schema.config.mts"),
    ).toEqual([]);
  });

  it("doesn't mistake this repository's own folders for the library", async () => {
    const code = 'import { stripeProvider } from "@/lib/billing/stripe";';
    expect(await refusals(code, "src/features/reports/actions.ts")).toEqual([]);
  });

  it("still refuses another area's internals", async () => {
    const code = 'import { x } from "@/lib/billing/internal/catalog";';
    expect(await refusals(code, "src/features/reports/actions.ts")).toEqual([
      expect.stringContaining("Billing's internals are for billing itself"),
    ]);
    expect(await refusals(code, "src/lib/billing/x.ts")).toEqual([]);
  });
});
