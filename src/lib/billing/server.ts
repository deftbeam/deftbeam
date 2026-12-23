import "server-only";

import { count, eq, and, gt, isNull, ne, or } from "drizzle-orm";
import { cache } from "react";

import { FREE_ROLE } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import { billingAccount, invitation, member } from "@/lib/db/schema";
import { env } from "@/lib/env";

import { planInEffect } from "./entitlements";
import { billingExtensions } from "./extensions";
import type { LocalBilling } from "./local";
import { createBillingProvider, createLocalBillingFromEnv } from "./provider";
import type { BillingProvider } from "./types";

let provider: BillingProvider | undefined;
let localBilling: LocalBilling | undefined;

/** The configured payment provider (BILLING_PROVIDER). */
export function billingProvider(): BillingProvider {
  provider ??= createBillingProvider(env);
  return provider;
}

/** False with BILLING_PROVIDER=none: nothing can be bought, so the app offers no checkout. */
export function billingEnabled(): boolean {
  return env.BILLING_PROVIDER !== "none";
}

/** The local provider's extra tools, or null when billing goes through a real provider. */
export function localBillingTools(): LocalBilling | null {
  if (env.BILLING_PROVIDER !== "local") return null;
  localBilling ??= createLocalBillingFromEnv(env);
  return localBilling;
}

/** The account as it is now, for code that has just written it: `getBillingAccount` is cached. */
export async function readBillingAccount(organizationId: string) {
  const [account] = await db
    .select()
    .from(billingAccount)
    .where(eq(billingAccount.organizationId, organizationId))
    .limit(1);
  return account ?? null;
}

export const getBillingAccount = cache(readBillingAccount);

/**
 * What the organization's plan allows: its stored subscription's plan, or a higher one granted by
 * a billing module (`grantedPlan`) while it lasts. `grant` is set when a grant's plan applies.
 */
export async function getEntitlements(organizationId: string) {
  const [account, grants] = await Promise.all([
    getBillingAccount(organizationId),
    Promise.all(billingExtensions.map((extension) => extension.grantedPlan?.(organizationId))),
  ]);
  const { plan, grant } = planInEffect(
    account,
    grants.map((granted) => granted ?? null),
  );
  return { plan, account, grant };
}

// Viewers are free: they count toward no member limit and no per-member price
// (`takesSeat()` in src/lib/auth/roles.ts). The UI only ever gives "viewer" on its own.

/**
 * Members who take a seat: what per-member plans bill for (invitations and viewers aren't
 * billed).
 */
/** What the counts read through: the app's database, or a transaction holding a lock. */
type Reader = Pick<typeof db, "select">;

export async function countMembers(organizationId: string, reader: Reader = db): Promise<number> {
  const [row] = await reader
    .select({ value: count() })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), ne(member.role, FREE_ROLE)));
  return row?.value ?? 0;
}

/** Seats in use: members plus invitations that can still be accepted, viewers left out. */
export async function countSeats(organizationId: string, reader: Reader = db): Promise<number> {
  const [members, [invitations]] = await Promise.all([
    countMembers(organizationId, reader),
    reader
      .select({ value: count() })
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, organizationId),
          eq(invitation.status, "pending"),
          gt(invitation.expiresAt, new Date()),
          // An invitation without a role becomes a member.
          or(isNull(invitation.role), ne(invitation.role, FREE_ROLE)),
        ),
      ),
  ]);
  return members + (invitations?.value ?? 0);
}
