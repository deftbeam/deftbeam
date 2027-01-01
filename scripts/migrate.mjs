// Applies pending migrations from drizzle/ in production: `pnpm db:migrate:deploy`, or the
// Docker `migrate` target. Unlike `pnpm db:migrate` it needs only runtime dependencies and
// DATABASE_URL in the environment (no .env file, no drizzle-kit).
//
// With --vercel (vercel.json's build command) it runs only for production deployments: preview
// deployments use the same database, and a branch's migration must not reach it before the branch
// is merged.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

if (process.argv.includes("--vercel") && process.env.VERCEL_ENV !== "production") {
  console.log(`Migrations skipped: a ${process.env.VERCEL_ENV ?? "local"} build, not production.`);
  process.exit(0);
}

// Neon's Vercel integration also sets a direct connection; migrations run on it rather than
// through the pooler.
const variable = process.env.DATABASE_URL_UNPOOLED ? "DATABASE_URL_UNPOOLED" : "DATABASE_URL";
const url = process.env[variable];
if (!url) {
  console.error(
    "✖ DATABASE_URL is not set. Pass it in the environment: this command doesn't read .env.\n" +
      "  On your own computer, run pnpm db:migrate instead, which does.",
  );
  process.exit(1);
}

const UNREACHABLE =
  `Check that it's running, that ${variable} has the right host and port, and that this\n` +
  "  machine or container may connect to it.";
const CONNECTION_HINTS = {
  ECONNREFUSED: UNREACHABLE,
  ENOTFOUND: UNREACHABLE,
  ETIMEDOUT: UNREACHABLE,
  CONNECT_TIMEOUT: UNREACHABLE,
  "28P01": `The user name or password in ${variable} is wrong.`,
  "3D000": `There's no database of that name: create it, or correct the name in ${variable}.`,
};

let client;
try {
  client = postgres(url, { max: 1, onnotice: () => {} });
} catch (error) {
  if (error.code !== "ERR_INVALID_URL") throw error;
  // Node prints this error with the whole address, password included.
  console.error(
    `✖ ${variable} isn't a valid address (postgres://user:password@host:port/database).\n` +
      "  Special characters in the password must be percent-encoded: @ is %40, # is %23, / is %2F.",
  );
  process.exit(1);
}
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log("Migrations applied.");
} catch (error) {
  // Drizzle wraps the driver's error. A failed migration keeps its full trace; not getting in at
  // all needs only the reason and where it tried, never the URL, which holds the password.
  const { code } = error.cause ?? error;
  const hint = CONNECTION_HINTS[code];
  if (!hint) throw error;
  const { host, port, database } = client.options;
  console.error(
    `✖ Can't connect to the database ${database} at ${host[0]}:${port[0]} (${code}).\n  ${hint}`,
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
