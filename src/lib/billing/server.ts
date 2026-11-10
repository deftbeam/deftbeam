import "server-only";

import { count, eq, and, gt } from "drizzle-orm";
import { cache } from "react";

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

export const getBillingAccount = cache(async (organizationId: string) => {
  const [account] = await db
    .select()
    .from(billingAccount)
    .where(eq(billingAccount.organizationId, organizationId))
    .limit(1);
  return account ?? null;
});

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

/** Members of the organization: what per-member plans bill for (invitations aren't billed). */
export async function countMembers(organizationId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(member)
    .where(eq(member.organizationId, organizationId));
  return row?.value ?? 0;
}

/** Seats in use: current members plus invitations that can still be accepted. */
export async function countSeats(organizationId: string): Promise<number> {
  const [[members], [invitations]] = await Promise.all([
    db.select({ value: count() }).from(member).where(eq(member.organizationId, organizationId)),
    db
      .select({ value: count() })
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, organizationId),
          eq(invitation.status, "pending"),
          gt(invitation.expiresAt, new Date()),
        ),
      ),
  ]);
  return (members?.value ?? 0) + (invitations?.value ?? 0);
}
