import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// The end-to-end tests run on a database of their own, never the one `pnpm dev` uses: their
// sign-ups, organizations and purchases would otherwise pile up in the development data, and a
// dev server's job runner would take the jobs the tests queue (docs/pitfalls.md). It's the
// configured database's name with `_e2e` added, on the same server, created and migrated by
// scripts/e2e-database.mjs before each run. E2E_DATABASE_URL names another one.

// The files `next start` reads, in its order: the first that sets the variable wins.
const ENV_FILES = [".env.production.local", ".env.local", ".env.production", ".env"];

function configured(name: string): string | undefined {
  if (process.env[name]) return process.env[name];
  for (const file of ENV_FILES) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const value = parseEnv(text)[name];
    if (value) return value;
  }
  return undefined;
}

function e2eDatabaseUrl(): string {
  const explicit = process.env.E2E_DATABASE_URL;
  if (explicit) return explicit;
  const url = configured("DATABASE_URL");
  if (!url) {
    throw new Error("DATABASE_URL is not set: run `pnpm dev:setup`, or set E2E_DATABASE_URL.");
  }
  const parsed = new URL(url);
  const name = decodeURIComponent(parsed.pathname.slice(1));
  if (!name.endsWith("_e2e")) parsed.pathname = `/${encodeURIComponent(`${name}_e2e`)}`;
  return parsed.toString();
}

const url = e2eDatabaseUrl();

/** For a test server's `env`: both names, so migrations can't reach a direct connection's database. */
export const e2eDatabaseEnv = { DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };

// The test workers and the scripts a test runs (`pnpm admin:grant`, a direct query) inherit this
// process's environment, and `.env` never overrides a variable already set: so they reach the
// tests' database too, not the development one.
Object.assign(process.env, e2eDatabaseEnv);

/** Run before the build: creates the database if it's missing, then applies the migrations. */
export const prepareE2eDatabase = "node scripts/e2e-database.mjs";
