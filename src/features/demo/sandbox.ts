import "server-only";

import { createHmac } from "node:crypto";

import { and, arrayContains, count, eq, gt, inArray, sql } from "drizzle-orm";

import { demoSeeders } from "@/features/extensions";
import type { Locale } from "@/i18n/routing";
import { getTranslator } from "@/i18n/translator";
import { createDemoAccount, type DemoAccount } from "@/lib/auth/demo/demo";
import { db } from "@/lib/db";
import {
  demoSandbox,
  invitation,
  member,
  notification,
  organization,
  project,
  user,
} from "@/lib/db/schema";
import { env } from "@/lib/env";

import { sandboxExpiry } from "./limits";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** A visitor's IP address as a keyed hash: enough to count their sandboxes, not to recover it. */
export function visitorKey(ip: string | null): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(ip ?? "unknown")
    .digest("base64url");
}

/** What the limits in ./limits.ts are checked against. */
export async function sandboxCounts(visitor: string, now: Date) {
  const [[fromVisitor], [live]] = await Promise.all([
    db
      .select({ value: count() })
      .from(demoSandbox)
      .where(
        and(
          eq(demoSandbox.visitor, visitor),
          gt(demoSandbox.createdAt, new Date(now.getTime() - HOUR)),
        ),
      ),
    db.select({ value: count() }).from(demoSandbox).where(gt(demoSandbox.expiresAt, now)),
  ]);
  return { fromVisitorLastHour: fromVisitor?.value ?? 0, live: live?.value ?? 0 };
}

/** The sandbox a demo account belongs to, if any. Its owner is the first of its accounts. */
export async function sandboxOf(userId: string) {
  const [sandbox] = await db
    .select({
      organizationId: demoSandbox.organizationId,
      userIds: demoSandbox.userIds,
      expiresAt: demoSandbox.expiresAt,
    })
    .from(demoSandbox)
    .where(arrayContains(demoSandbox.userIds, [userId]))
    .limit(1);
  return sandbox ? { ...sandbox, ownerId: sandbox.userIds[0] } : null;
}

/**
 * The sandbox's accounts that are members of its organization, with their roles: the people a
 * visitor can view the demo as. The owner comes first.
 */
export async function sandboxMembers(sandbox: { organizationId: string; userIds: string[] }) {
  const rows = await db
    .select({ id: user.id, name: user.name, role: member.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, sandbox.organizationId),
        inArray(member.userId, sandbox.userIds),
      ),
    );
  return rows.sort((a, b) => sandbox.userIds.indexOf(a.id) - sandbox.userIds.indexOf(b.id));
}

/** Records an account the sandbox created later, so the cleanup deletes it with the rest. */
export async function addSandboxAccount(organizationId: string, userId: string) {
  await db
    .update(demoSandbox)
    .set({ userIds: sql`array_append(${demoSandbox.userIds}, ${userId})` })
    .where(eq(demoSandbox.organizationId, organizationId));
}

/**
 * Creates a sandbox with sample data and returns its owner, ready to sign in. The data stays
 * inside the Free plan's limits (3 seats, 3 projects), so the first things a visitor tries lead
 * them to its limits and to the upgrade, which Stripe's test mode lets them complete.
 */
export async function createSandbox({
  visitor,
  locale,
  now,
}: {
  visitor: string;
  locale: Locale;
  now: Date;
}): Promise<DemoAccount> {
  const t = await getTranslator(locale);
  const key = crypto.randomUUID().slice(0, 8);
  const ago = (ms: number) => new Date(now.getTime() - ms);

  const owner = await createDemoAccount({
    name: t("demo.sample.you"),
    // Unique per sandbox, since addresses are unique across accounts; plus-addressing keeps them
    // readable.
    email: `alex.morgan+${key}@example.com`,
    locale,
  });
  const teammate = {
    id: crypto.randomUUID(),
    name: t("demo.sample.teammate"),
    email: `maya.chen+${key}@example.com`,
  };
  const organizationId = crypto.randomUUID();
  const organizationName = t("demo.sample.organization");
  const userIds = [owner.id, teammate.id];

  try {
    await db.transaction(async (tx) => {
      await tx.insert(user).values({ ...teammate, emailVerified: true, locale });
      await tx.insert(organization).values({
        id: organizationId,
        name: organizationName,
        slug: `demo-${key}`,
        createdAt: ago(30 * DAY),
      });
      await tx.insert(member).values([
        {
          id: crypto.randomUUID(),
          organizationId,
          userId: teammate.id,
          role: "admin",
          createdAt: ago(21 * DAY),
        },
        // Joined last, so the visitor's new session starts in this organization.
        {
          id: crypto.randomUUID(),
          organizationId,
          userId: owner.id,
          role: "owner",
          createdAt: now,
        },
      ]);
      await tx.insert(invitation).values({
        id: crypto.randomUUID(),
        organizationId,
        email: `diego.alvarez+${key}@example.com`,
        role: "member",
        status: "pending",
        inviterId: teammate.id,
        createdAt: ago(DAY),
        expiresAt: new Date(now.getTime() + 6 * DAY),
      });
      await tx.insert(project).values([
        {
          organizationId,
          name: t("demo.sample.projects.robot.name"),
          description: t("demo.sample.projects.robot.description"),
          createdById: teammate.id,
          createdAt: ago(9 * DAY),
        },
        {
          organizationId,
          name: t("demo.sample.projects.calibration.name"),
          description: t("demo.sample.projects.calibration.description"),
          createdById: teammate.id,
          createdAt: ago(2 * DAY),
        },
      ]);
      await tx.insert(notification).values({
        userId: owner.id,
        organizationId,
        type: "invitationAccepted",
        // Stored with the organization's name, as notify() stores it.
        data: { name: teammate.name, organization: organizationName },
        createdAt: ago(3 * HOUR),
      });
      await tx.insert(demoSandbox).values({
        organizationId,
        userIds,
        visitor,
        createdAt: now,
        expiresAt: sandboxExpiry(now),
      });
    });

    const sandbox = {
      organizationId,
      ownerId: owner.id,
      teammates: [{ id: teammate.id, name: teammate.name }],
      locale,
      t,
      now,
    };
    for (const seed of demoSeeders) await seed(sandbox);
  } catch (error) {
    // Nothing half-made may outlive the request: without its sandbox row the cleanup would never
    // find these accounts.
    await db.delete(organization).where(eq(organization.id, organizationId));
    await db.delete(user).where(inArray(user.id, userIds));
    throw error;
  }
  return owner;
}
