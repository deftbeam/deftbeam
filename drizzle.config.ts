import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

import { parseEnv } from "./src/lib/env-schema";

// Load .env files exactly the way Next.js does, so drizzle-kit and the app always agree.
loadEnvConfig(process.cwd());
const env = parseEnv(process.env);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: env.DATABASE_URL },
  strict: true,
  verbose: true,
});
