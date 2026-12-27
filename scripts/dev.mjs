// `pnpm dev`: the Next.js dev server on the port of NEXT_PUBLIC_APP_URL.
//
// Plain `next dev` moves to the next free port when 3000 is taken, but the app still believes it
// lives at NEXT_PUBLIC_APP_URL: sign-in is then refused ("Invalid origin"), and links in emails
// and redirects lead to whatever runs on the old port. So the port comes from the app's own
// address, and a taken port stops here with what to do, instead of starting somewhere else.
// To run several apps on one computer, give each its own port in its NEXT_PUBLIC_APP_URL; their
// sign-ins stay apart too (src/lib/auth/internal/cookie-prefix.ts).
//
// Pass `--seed` (`--seed=minimal` for demo accounts only, `--no-seed` to override) or set
// `DEV_SEED=full` in `.env` to run the local seed before starting the server; `DEV_SEED` applies to
// every start, so it seeds only a database that doesn't have the data yet.

import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join } from "node:path";

import nextEnv from "@next/env";

import { parseDevArgs } from "./dev-args.mjs";

nextEnv.loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });

const parsed = parseDevArgs(process.argv.slice(2), process.env);
if (parsed.error) {
  console.error(`\n✖ ${parsed.error}\n`);
  process.exit(1);
}

const args = [...parsed.nextArgs];
const portGiven = args.some((arg) => /^(-p|--port)(=|$)/.test(arg)) || Boolean(process.env.PORT);
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
const local =
  URL.canParse(appUrl) && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(appUrl).hostname);

if (local && !portGiven) {
  const url = new URL(appUrl);
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  if (!(await isFree(port))) {
    const suggestion = await firstFree(port + 1);
    console.error(`
✖ Port ${port} is already in use, probably by another app on this computer (another copy of
  this project, or a different one).

  This app lives at ${url.origin} (NEXT_PUBLIC_APP_URL), and signing in only works at that
  address, so it won't start on another port. Either stop the other app, or give this one its own
  port in .env:

    NEXT_PUBLIC_APP_URL=${url.protocol}//${url.hostname}:${suggestion}
`);
    process.exit(1);
  }
  args.push("--port", String(port));
}

if (parsed.seed) {
  if (appUrl && !local) {
    console.error(
      "\n✖ Refusing to seed on startup: NEXT_PUBLIC_APP_URL is not localhost. The demo accounts are for local use only.\n",
    );
    process.exit(1);
  }
  const seedArgs = [join(import.meta.dirname, "seed.mjs")];
  if (parsed.seed === "minimal") seedArgs.push("--minimal");
  if (parsed.onlyIfMissing) seedArgs.push("--if-missing");
  const seeded = spawnSync(process.execPath, seedArgs, { stdio: "inherit" });
  if (seeded.status !== 0) {
    console.error("\n  To start without the sample data: pnpm dev --no-seed\n");
    process.exit(seeded.status ?? 1);
  }
}

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", ...args], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));

/** Whether nothing listens on `port`, on any address (Next.js listens on all of them). */
function isFree(port) {
  return new Promise((resolve) => {
    const server = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => server.close(() => resolve(true)))
      .listen(port);
  });
}

async function firstFree(from) {
  for (let port = from; port < from + 100; port++) if (await isFree(port)) return port;
  return from;
}
