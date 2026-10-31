import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "./server";

// Serves every Better Auth endpoint under /api/auth/* (see src/app/api/auth/[...all]/route.ts).
export const { GET, POST } = toNextJsHandler(auth);
