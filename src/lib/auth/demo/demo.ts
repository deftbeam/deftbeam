import "server-only";

import { randomBytes } from "node:crypto";

import { headers } from "next/headers";

import { auth } from "../server";

// The public demo's accounts (DEMO_MODE, src/features/demo): a sandbox's owner, and the people a
// visitor opens an invitation as. None has a password anyone knows: signing in sets a new random
// one and uses it at once, so the session is the only way in. Each is deleted with its sandbox.

export type DemoAccount = { id: string; email: string };

/** Creates a demo account, already verified, without signing anyone in. */
export async function createDemoAccount(user: {
  name: string;
  email: string;
  locale: string;
}): Promise<DemoAccount> {
  const context = await auth.$context;
  const created = await context.internalAdapter.createUser(
    { ...user, emailVerified: true },
    { method: "admin" },
  );
  return { id: created.id, email: created.email };
}

/**
 * Signs the current visitor in as a demo account, from a Server Action, replacing their session.
 * A new session starts in the organization the account joined last (./server.ts).
 */
export async function signInDemoAccount(account: DemoAccount) {
  const context = await auth.$context;
  const password = randomBytes(24).toString("base64url");
  const hash = await context.password.hash(password);
  const accounts = await context.internalAdapter.findAccounts(account.id);
  if (accounts.some((linked) => linked.providerId === "credential")) {
    await context.internalAdapter.updatePassword(account.id, hash);
  } else {
    await context.internalAdapter.linkAccount({
      userId: account.id,
      providerId: "credential",
      accountId: account.id,
      password: hash,
    });
  }
  await auth.api.signInEmail({
    body: { email: account.email, password },
    headers: await headers(),
  });
}
