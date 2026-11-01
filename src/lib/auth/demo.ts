import "server-only";

import { randomBytes } from "node:crypto";

import { headers } from "next/headers";

import { auth } from "./server";

// The public demo's accounts (DEMO_MODE, src/features/demo). Each visitor gets an owner account
// with a random password nobody sees: the session it signs them into is the only way in, and the
// account is deleted with its sandbox a day later.

export type DemoOwner = { id: string; email: string; password: string };

/** Creates a sandbox's owner, already verified, without signing anyone in yet. */
export async function createDemoOwner(user: {
  name: string;
  email: string;
  locale: string;
}): Promise<DemoOwner> {
  const context = await auth.$context;
  const password = randomBytes(24).toString("base64url");
  const created = await context.internalAdapter.createUser(
    { ...user, emailVerified: true },
    { method: "admin" },
  );
  await context.internalAdapter.linkAccount({
    userId: created.id,
    providerId: "credential",
    accountId: created.id,
    password: await context.password.hash(password),
  });
  return { id: created.id, email: user.email, password };
}

/**
 * Signs the current visitor in as the owner, from a Server Action. Call it once the sandbox's
 * organization exists: a new session starts in the organization joined last (./server.ts).
 */
export async function signInDemoOwner(owner: DemoOwner) {
  await auth.api.signInEmail({
    body: { email: owner.email, password: owner.password },
    headers: await headers(),
  });
}
