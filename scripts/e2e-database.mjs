// Prepares the end-to-end tests' own database (e2e/support/database.ts), which each Playwright
// config runs before building its server: creates it on the configured server if it doesn't
// exist, then applies the migrations, so a fresh clone or a new migration needs no extra step.
// DATABASE_URL is the tests' database here, set by the config.
//
// Two checkouts with different migrations (two branches, a fork) can name the same test database.
// If it holds a migration this checkout doesn't have, in this checkout's order, it was made by
// other code and is dropped and created again: it only ever holds test data. Only a database whose
// name ends in `_e2e` is ever dropped.
import { readFileSync } from "node:fs";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (playwright.config.ts sets it for the test server).");
  process.exit(1);
}
const name = decodeURIComponent(new URL(url).pathname.slice(1));
const quoted = `"${name.replaceAll('"', '""')}"`;

// The migrations this checkout has, by the timestamp drizzle records for each one applied.
const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8"));
const ours = journal.entries.map((entry) => String(entry.when));

async function applied() {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [{ table }] = await client`select to_regclass('drizzle.__drizzle_migrations') as table`;
    if (!table) return [];
    const rows = await client`select created_at from drizzle.__drizzle_migrations order by id`;
    return rows.map((row) => String(row.created_at));
  } finally {
    await client.end();
  }
}

// CREATE and DROP DATABASE can't run inside the database they act on: use the server's own one.
const server = new URL(url);
server.pathname = "/postgres";
const admin = postgres(server.toString(), { max: 1, onnotice: () => {} });
try {
  const [found] = await admin`select 1 from pg_database where datname = ${name}`;
  if (!found) {
    await admin.unsafe(`create database ${quoted}`);
    console.log(`Created the e2e database ${name}.`);
  } else {
    const theirs = await applied();
    const foreign = theirs.some((when, index) => ours[index] !== when);
    if (foreign) {
      if (!name.endsWith("_e2e")) {
        console.error(
          `${name} holds migrations this checkout doesn't have. It isn't dropped, since its name ` +
            "doesn't end in _e2e: point E2E_DATABASE_URL at a database for the tests alone.",
        );
        process.exit(1);
      }
      await admin.unsafe(`drop database ${quoted} with (force)`);
      await admin.unsafe(`create database ${quoted}`);
      console.log(`Created ${name} again: it held migrations from other code.`);
    }
  }
} finally {
  await admin.end();
}

const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log(`Migrations applied to ${name}.`);
} finally {
  await client.end();
}
