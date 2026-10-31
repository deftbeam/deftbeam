// Checks the local setup and says how to fix each problem: `pnpm dev:doctor`. Read-only; safe to
// run any time, especially when `pnpm dev:setup`, `pnpm dev` or the tests fail for no clear reason.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import nextEnv from "@next/env";
import { chromium } from "@playwright/test";
import postgres from "postgres";

import { smtpOptions } from "../src/lib/email/smtp";
import { parseEnv, type Env } from "../src/lib/env-schema";
import { getJobsStatus } from "../src/lib/jobs/runner";

import { doctorModules } from "./doctor/modules.mjs";

const MIN_NODE = [22, 12];
const failures: string[] = [];

function ok(label: string, detail?: string) {
  console.log(`✔ ${label}${detail ? ` (${detail})` : ""}`);
}
function warn(label: string, fix: string) {
  console.log(`⚠ ${label}\n    ${fix}`);
}
function fail(label: string, fix: string) {
  failures.push(label);
  console.log(`✖ ${label}\n    ${fix.replaceAll("\n", "\n    ")}`);
}

function checkNode() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
    fail(
      `Node.js ${process.versions.node}`,
      `Install Node.js ${MIN_NODE.join(".")} or newer (https://nodejs.org).`,
    );
  } else {
    ok(`Node.js ${process.versions.node}`);
  }
}

function checkPnpm() {
  const wanted = JSON.parse(readFileSync("package.json", "utf8")).packageManager.split("@")[1];
  const result = spawnSync("pnpm --version", { encoding: "utf8", shell: true });
  const found = result.status === 0 ? result.stdout.trim() : undefined;
  if (!found) {
    fail(
      "pnpm not found",
      `Run \`corepack enable\`, or if that fails, \`npm install -g pnpm@${wanted}\`.`,
    );
  } else if (found.split(".")[0] !== wanted.split(".")[0]) {
    warn(
      `pnpm ${found} (this project uses ${wanted})`,
      `Run \`corepack enable\` or \`npm install -g pnpm@${wanted}\` to match.`,
    );
  } else {
    ok(`pnpm ${found}`);
  }
}

function checkEnv(): Env | undefined {
  if (!existsSync(".env")) {
    fail(".env is missing", "Run `pnpm dev:setup`, or copy .env.example to .env.");
    return undefined;
  }
  nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
  try {
    const env = parseEnv(process.env);
    ok(".env is valid");
    return env;
  } catch (error) {
    fail(".env has problems", error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

/** Whether the same database answers at 127.0.0.1, for a `localhost` that resolves to ::1 only. */
async function reachableOverIpv4(url: URL): Promise<boolean> {
  const ipv4 = new URL(url);
  ipv4.hostname = "127.0.0.1";
  const sql = postgres(ipv4.toString(), { max: 1, connect_timeout: 3, onnotice: () => {} });
  try {
    await sql`select 1`;
    return true;
  } catch {
    return false;
  } finally {
    await sql.end();
  }
}

async function checkDatabase(env: Env): Promise<boolean> {
  const url = new URL(env.DATABASE_URL);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const sql = postgres(env.DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
  try {
    await sql`select 1`;
    ok("Database is reachable", `${url.hostname}:${url.port || 5432}${url.pathname}`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const dockerRunning = spawnSync("docker info", { stdio: "ignore", shell: true }).status === 0;
    if (url.hostname === "localhost" && (await reachableOverIpv4(url))) {
      fail(
        "Can't reach the database at localhost, but 127.0.0.1 works",
        "On this machine localhost resolves to IPv6 (::1), where the database doesn't answer.\n" +
          "Change localhost to 127.0.0.1 in DATABASE_URL in .env (pnpm dev:setup does it for you).",
      );
    } else if (local && !dockerRunning) {
      fail(
        "Can't reach the database, and Docker isn't running",
        "Start Docker Desktop (or the Docker daemon), then run `pnpm db:up`.\n" +
          "Or point DATABASE_URL in .env at another PostgreSQL server.",
      );
    } else if (local) {
      fail(
        `Can't reach the database (${reason})`,
        "Run `pnpm db:up`. If port 5432 is taken by another Postgres, set POSTGRES_PORT and the\n" +
          "port in DATABASE_URL to a free one.",
      );
    } else {
      fail(`Can't reach the database (${reason})`, "Check DATABASE_URL in .env.");
    }
    await sql.end();
    return false;
  }

  const journal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8"));
  const expected: number = journal.entries.length;
  let applied = 0;
  try {
    const [row] = await sql`select count(*)::int as count from drizzle.__drizzle_migrations`;
    applied = row.count;
  } catch {
    // No migrations table yet: nothing has been applied.
  }
  if (applied < expected) {
    fail(`${expected - applied} database migration(s) not applied`, "Run `pnpm db:migrate`.");
  } else {
    ok("Database migrations are up to date");
  }
  await sql.end();
  return true;
}

async function checkJobs(env: Env) {
  const where = {
    app: "processed by the app server (`pnpm dev` or `pnpm start`)",
    worker: "processed by `pnpm jobs:work`",
    cron: "processed when /api/jobs/run is called (Vercel Cron)",
  }[env.JOBS_RUNNER];
  let status: Awaited<ReturnType<typeof getJobsStatus>>;
  try {
    status = await getJobsStatus(env);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warn(`Couldn't read the job queue (${reason})`, "Check that the database is reachable.");
    return;
  }
  if (!status.installed) {
    ok(
      "Background jobs",
      `JOBS_RUNNER=${env.JOBS_RUNNER}; the queue is set up when jobs first run`,
    );
    return;
  }
  if (status.processors.length > 0) {
    ok("Background jobs are being processed", status.processors.join(", "));
  } else if (env.JOBS_RUNNER === "cron") {
    ok("Background jobs", where);
  } else {
    warn(
      `Nothing is processing background jobs right now (JOBS_RUNNER=${env.JOBS_RUNNER}: ${where})`,
      env.JOBS_RUNNER === "app"
        ? "Fine while the app isn't running. Once started, it shows up here within 30 seconds."
        : "Start `pnpm jobs:work`. Once started, it shows up here within 30 seconds.",
    );
  }
  if (status.ready > 0 && status.processors.length === 0) {
    warn(`${status.ready} job(s) waiting to run`, `They run once jobs are ${where}.`);
  }
  if (status.failed > 0) {
    warn(
      `${status.failed} job(s) failed recently`,
      "The app or worker logs say why: look for lines starting with [jobs].",
    );
  }
}

function checkEmail(env: Env) {
  if (env.EMAIL_TRANSPORT === "outbox") {
    ok("Email", "outbox: emails are written to .outbox/, not delivered");
    if (env.NODE_ENV === "production") {
      warn("EMAIL_TRANSPORT=outbox in production", "Set up SMTP or Resend (docs/email.md).");
    }
    return;
  }
  let where = "Resend";
  if (env.EMAIL_TRANSPORT === "smtp") {
    const { host, port } = smtpOptions(env);
    where = `SMTP via ${host}:${port}`;
  }
  ok("Email", `${where}; try it with \`pnpm email:test you@example.com\``);
}

function checkSignIn(env: Env) {
  const providers = [
    ["Google", env.GOOGLE_CLIENT_ID],
    ["GitHub", env.GITHUB_CLIENT_ID],
  ].flatMap(([name, clientId]) => (clientId ? [name!] : []));
  const fromModules = doctorModules.flatMap((entry) => entry.signInProviders?.(env) ?? []);
  ok("Sign-in", ["email", "magic link", ...providers, ...fromModules].join(", "));
}

function checkBilling(env: Env) {
  const billing: Record<string, (env: Env) => string> = {
    local: () => "local test provider",
    stripe: () => "Stripe",
    ...Object.assign({}, ...doctorModules.map((entry) => entry.billingProviders)),
  };
  ok("Billing", billing[env.BILLING_PROVIDER]?.(env) ?? env.BILLING_PROVIDER);
}

function checkPlaywright() {
  if (existsSync(chromium.executablePath())) {
    ok("Playwright browser is installed");
  } else {
    warn(
      "Playwright browser is missing (only needed for `pnpm test:e2e`)",
      "Run `pnpm exec playwright install chromium`.",
    );
  }
}

console.log("Checking your Kitewell setup...\n");
checkNode();
checkPnpm();
const env = checkEnv();
if (env) {
  if (await checkDatabase(env)) await checkJobs(env);
  checkEmail(env);
  checkSignIn(env);
  checkBilling(env);
  for (const doctorModule of doctorModules) doctorModule.check?.(env, { ok, warn, fail });
}
checkPlaywright();

if (failures.length > 0) {
  console.log(
    `\n${failures.length} problem(s) to fix. Run \`pnpm dev:doctor\` again afterwards.\n`,
  );
  process.exit(1);
}
console.log("\nEverything looks good. Start the app with `pnpm dev`.\n");
