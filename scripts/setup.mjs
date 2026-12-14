// One-time local setup: `pnpm dev:setup`. Safe to run again; every step skips work already done.
//   1. checks Node.js
//   2. creates .env from .env.example, with a freshly generated BETTER_AUTH_SECRET
//   3. uses the database in DATABASE_URL if it's reachable, otherwise starts Postgres in Docker
//   4. applies migrations and adds the demo accounts and volume data (scripts/seed.mjs)
// When something fails, `pnpm dev:doctor` checks the whole setup and says how to fix each problem.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import nextEnv from "@next/env";
import postgres from "postgres";

import { describeNodeRange, nodeSatisfies, requiredNode } from "./node-version.mjs";
import { style } from "./terminal-style.mjs";

function fail(message) {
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
    `This project needs Node.js ${describeNodeRange(nodeRange)}; this is ${process.versions.node}.`,
  );
}
console.log(`  ${style.ok("✔")} Node.js ${process.versions.node}`);

step("Preparing .env");
let env = existsSync(".env") ? readFileSync(".env", "utf8") : readFileSync(".env.example", "utf8");
if (/^BETTER_AUTH_SECRET=\s*$/m.test(env)) {
  env = env.replace(
    /^BETTER_AUTH_SECRET=\s*$/m,
    `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64")}`,
  );
  console.log(`  ${style.ok("✔")} Generated BETTER_AUTH_SECRET`);
}
// Written with LF line endings: Docker and shells choke on CRLF in env files.
writeFileSync(".env", env.replace(/\r\n/g, "\n"));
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
        "  (or the Docker daemon), or point DATABASE_URL in .env at a PostgreSQL server, then run\n" +
        "  pnpm dev:setup again.",
    );
  }
  console.log("  Starting PostgreSQL in Docker");
  run("pnpm db:up");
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

step("Applying database migrations");
run("pnpm db:migrate");

step("Adding the demo accounts and volume data");
run("pnpm db:seed");

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const v = style.value;
console.log(`
${style.ok("✔ Setup complete.")} Start the app with:

    ${v("pnpm dev")}

Then open ${v(appUrl)} and sign in as ${v("demo@example.com")} / ${v("demo-password")},
or as admin@, billing@, member@ or viewer@example.com with the same password to see each role,
switch to Northwind Labs for long lists (or Empty Studio for empty ones),
or create your own account (confirmation emails land in .outbox/).

Then make it yours, starting with these (README.md, "Make it yours", lists every change):

    ${v("src/config/site.ts")}         product name, company, support email
    ${v("src/config/theme.ts")}        colors, corner radius, hero layout
    ${v("src/config/plans.ts")}        plans, prices, limits
    ${v("src/features/projects")}      your first feature starts as a copy of it
                               (.agents/skills/new-feature/SKILL.md)

How the code fits together: docs/architecture.md.
`);
