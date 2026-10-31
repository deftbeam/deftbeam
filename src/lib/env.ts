import "server-only";

import { parseEnv, type Env } from "./env-schema";

// Server code imports `env` instead of reading process.env, so a missing or malformed
// variable fails here with a clear message rather than deep inside a request.
//
// SKIP_ENV_VALIDATION=1 is for building a Docker image, where the real values only exist at
// runtime. Never set it on a running server: the app would start with an unchecked config.
export const env: Env = process.env.SKIP_ENV_VALIDATION
  ? (process.env as unknown as Env)
  : parseEnv(process.env);
