import "server-only";

import { arrayContains } from "drizzle-orm";

import { db } from "@/lib/db";
import { demoSandbox } from "@/lib/db/schema";
import { env } from "@/lib/env";

// Which public demo sandbox (DEMO_MODE, src/features/demo) an account belongs to. Sandboxes share
// one database and one domain of made-up addresses, so the auth hooks use this to keep each
// sandbox's invitations inside it.

async function sandboxOf(userId: string) {
  const [sandbox] = await db
    .select({ id: demoSandbox.id })
    .from(demoSandbox)
    .where(arrayContains(demoSandbox.userIds, [userId]))
    .limit(1);
  return sandbox?.id ?? null;
}

/** Whether the account is a public demo visitor's: one of a sandbox's, while the demo is on. */
export async function isDemoVisitor(userId: string) {
  return env.DEMO_MODE && (await sandboxOf(userId)) !== null;
}

/** Whether two accounts belong to the same sandbox, or both to none. */
export async function inSameDemoSandbox(userId: string, otherUserId: string) {
  const [one, other] = await Promise.all([sandboxOf(userId), sandboxOf(otherUserId)]);
  return one === other;
}
