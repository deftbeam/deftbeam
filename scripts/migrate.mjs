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
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log("Migrations applied.");
} finally {
  await client.end();
}
