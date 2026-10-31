// Applies pending migrations from drizzle/ in production: `pnpm db:migrate:deploy`, or the
// Docker `migrate` target. Unlike `pnpm db:migrate` it needs only runtime dependencies and
// DATABASE_URL in the environment (no .env file, no drizzle-kit).
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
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
