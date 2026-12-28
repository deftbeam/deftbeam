// One-time local setup: `pnpm dev:setup`. Safe to run again; every step skips work already done.
//   1. checks Node.js
//   2. creates .env from .env.example, with a freshly generated BETTER_AUTH_SECRET
//   3. uses the database in DATABASE_URL if it's reachable, otherwise starts Postgres in Docker
//   4. applies migrations and adds the demo accounts and volume data (scripts/seed.mjs)
// When something fails, `pnpm dev:doctor` checks the whole setup and says how to fix each problem.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

import nextEnv from "@next/env";
import postgres from "postgres";

import { remoteHosts } from "./local-database.mjs";
import { describeNodeRange, nodeSatisfies, requiredNode } from "./node-version.mjs";
import { style } from "./terminal-style.mjs";

// Set while a first run hasn't checked its database yet: stopping then takes the new .env away again,
// so the next run is a first run too and doesn't skip the check.
let undoEnv = false;

function fail(message) {
  if (undoEnv) rmSync(".env", { force: true });
  console.error(`\n${style.fail(`✖ ${message}`)}\n`);
  process.exit(1);
}

function step(message) {
  console.log(`\n${style.step(`▸ ${message}`)}`);
}

function run(command) {
  // `shell: true` so `pnpm` and `docker` resolve the same way they do in a terminal on Windows.
  const result = spawnSync(command, { stdio: "inherit", shell: true });
  if (result.status !== 0)
    fail(`"${command}" failed. Fix the error above and run pnpm dev:setup again.`);
}

step("Checking Node.js");
let nodeRange;
let nodeOk;
try {
  nodeRange = requiredNode();
  nodeOk = nodeSatisfies(process.versions.node, nodeRange);
} catch (error) {
  fail(`${error.message}.`);
}
if (!nodeOk) {
  fail(
    `This project needs Node.js ${describeNodeRange(nodeRange)}; this is ${process.versions.node}.\n` +
      "  Install it from https://nodejs.org, open a new terminal and run pnpm dev:setup again.",
  );
}
console.log(`  ${style.ok("✔")} Node.js ${process.versions.node}`);

step("Preparing .env");
const firstRun = !existsSync(".env");
let env = readFileSync(firstRun ? ".env.example" : ".env", "utf8");
if (/^BETTER_AUTH_SECRET=\s*$/m.test(env)) {
  env = env.replace(
    /^BETTER_AUTH_SECRET=\s*$/m,
    `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64")}`,
  );
  console.log(`  ${style.ok("✔")} Generated BETTER_AUTH_SECRET`);
}
// Written with LF line endings: Docker and shells choke on CRLF in env files.
writeFileSync(".env", env.replace(/\r\n/g, "\n"));
undoEnv = firstRun;
console.log(`  ${style.ok("✔")} .env is ready`);

async function databaseIsReachable(url) {
  if (!url) return false;
  const sql = postgres(url, { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    await sql`select 1`;
    return true;
  } catch {
    return false;
  } finally {
    await sql.end();
  }
}

async function hasTables(url) {
  const sql = postgres(url, { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    const [row] = await sql`select 1 from pg_tables where schemaname = 'public' limit 1`;
    return Boolean(row);
  } finally {
    await sql.end();
  }
}

// On some machines `localhost` resolves only to the IPv6 address ::1, where Docker's port isn't
// answering, while 127.0.0.1 works. Database drivers then time out with no clear error.
function withIpv4Loopback(url) {
  const parsed = new URL(url);
  if (parsed.hostname !== "localhost") return null;
  parsed.hostname = "127.0.0.1";
  return parsed.toString();
}

step("Connecting to the database");
nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
if (await databaseIsReachable(process.env.DATABASE_URL)) {
  // An existing PostgreSQL server (or the Docker one, already running): no Docker needed.
  console.log(`  ${style.ok("✔")} Using the database in DATABASE_URL`);
} else {
  if (spawnSync("docker info", { stdio: "ignore", shell: true }).status !== 0) {
    fail(
      "Can't reach the database in DATABASE_URL, and Docker isn't running. Start Docker Desktop\n" +
        "  (or the Docker daemon) and run pnpm dev:setup again. To use a PostgreSQL server you already\n" +
        "  have, set DATABASE_URL in .env first (copy .env.example to .env if there's none).",
    );
  }
  console.log("  Starting PostgreSQL in Docker");
  run("pnpm db:up");
  undoEnv = false;
  if (!(await databaseIsReachable(process.env.DATABASE_URL))) {
    const ipv4 = withIpv4Loopback(process.env.DATABASE_URL);
    if (!ipv4 || !(await databaseIsReachable(ipv4))) {
      fail(
        "PostgreSQL started, but the app can't connect with DATABASE_URL. Check the host, port and\n" +
          "  password in .env, then run pnpm dev:doctor.",
      );
    }
    writeFileSync(
      ".env",
      readFileSync(".env", "utf8").replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${ipv4}`),
    );
    // Commands run below inherit this process's environment, which still has the old value.
    process.env.DATABASE_URL = ipv4;
    console.log(
      "  On this machine localhost means IPv6 (::1), where the database doesn't answer:\n" +
        "  changed DATABASE_URL in .env to use 127.0.0.1",
    );
  }
}

// Every copy of this code starts with the same DATABASE_URL, so on a copy's first run a database
// that already has tables is most likely another copy's: migrating and seeding it would mix the
// two. The same goes for one Docker just started: copies with the same COMPOSE_PROJECT_NAME share
// its volume. The next run has a .env, so it goes ahead with whatever that names.
undoEnv = false;
if (firstRun && (await hasTables(process.env.DATABASE_URL))) {
  fail(
    "The database in DATABASE_URL already has tables, probably another app's on this computer.\n" +
      "  Nothing was changed in it. To give this app its own, change these four in .env:\n\n" +
      "    NEXT_PUBLIC_APP_URL    a free port, such as http://localhost:3001\n" +
      "    POSTGRES_PORT          a free port, such as 5433\n" +
      "    DATABASE_URL           the same port as POSTGRES_PORT\n" +
      "    COMPOSE_PROJECT_NAME   a name of its own\n\n" +
      "  Then run pnpm dev:setup again. If the database is this app's, just run it again.",
  );
}

step("Applying database migrations");
run("pnpm db:migrate");

step("Adding the demo accounts and volume data");
const remote = remoteHosts(postgres(process.env.DATABASE_URL));
if (remote.length > 0) {
  console.log(
    `  Skipped: DATABASE_URL is on ${remote.join(", ")}, not this computer, and the demo accounts have a\n` +
      "  published password. If it's a development database of your own: pnpm db:seed --remote-database",
  );
} else {
  run("pnpm db:seed");
}

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const v = style.value;
const signIn =
  remote.length > 0
    ? "create your account (its confirmation email lands in .outbox/)."
    : `sign in as ${v("demo@example.com")} / ${v("demo-password")},
or as admin@, billing@, member@ or viewer@example.com with the same password to see each role,
switch to Northwind Labs for long lists (or Empty Studio for empty ones),
or create your own account (confirmation emails land in .outbox/).`;
console.log(`
${style.ok("✔ Setup complete.")} Start the app with:

    ${v("pnpm dev")}

Then open ${v(appUrl)} and ${signIn}

Then make it yours, starting with these (README.md, "Make it yours", lists every change):

    ${v("src/config/site.ts")}         product name, company, support email
    ${v("src/config/theme.ts")}        colors, corner radius, hero layout
    ${v("src/config/plans.ts")}        plans, prices, limits
    ${v("src/features/projects")}      your first feature starts as a copy of it
                               (.agents/skills/new-feature/SKILL.md)

How the code fits together: docs/architecture.md.
`);
