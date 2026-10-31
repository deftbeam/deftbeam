import { createHash, timingSafeEqual } from "node:crypto";

import { connection } from "next/server";

import { env } from "@/lib/env";
import { runDueJobsOnce } from "@/lib/jobs/server";

// Processes due background jobs, for JOBS_RUNNER=cron: platforms without long-running processes
// (Vercel) call this on a schedule. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` and
// uses GET. With any other JOBS_RUNNER a process already handles jobs, so the route doesn't exist.
export const maxDuration = 60;

// Comparing hashes keeps the comparison constant-time whatever the header's length.
function isAuthorized(header: string | null, secret: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header ?? ""), digest(`Bearer ${secret}`));
}

export async function GET(request: Request) {
  await connection();
  if (env.JOBS_RUNNER !== "cron" || !env.CRON_SECRET) {
    return new Response("Not found", { status: 404 });
  }
  if (!isAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }
  // Stop starting jobs well before maxDuration, leaving time to finish the last one.
  const processed = await runDueJobsOnce(Date.now() + 40_000);
  return Response.json({ processed });
}
