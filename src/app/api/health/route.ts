import { sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/lib/db";

// Liveness check for load balancers and uptime monitors: 200 when the database answers.
export async function GET() {
  // Keep this out of prerendering; it must reflect the database at request time.
  await connection();

  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("Health check failed: database unreachable", error);
    return Response.json({ status: "error", database: "unreachable" }, { status: 503 });
  }
}
