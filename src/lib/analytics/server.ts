import "server-only";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";

import type { AuthExtension } from "@/lib/auth/extension";
import { db } from "@/lib/db";
import { analyticsOptOut } from "@/lib/db/schema";
import { env } from "@/lib/env";
import type { EventListener } from "@/lib/events/types";

import { analyticsEnabled, track, type AnalyticsEvent } from "./index";
import { declinesTracking, type AnalyticsValue } from "./privacy";

// What the app tells product analytics (docs/analytics.md, "What's sent"): a few product events
// from the event listener and the sign-up hooks, each only for people who haven't opted out and
// whose browser doesn't ask not to be tracked.

/** Whether this person turned analytics off in their account settings. */
export async function hasOptedOut(userId: string) {
  const [row] = await db
    .select({ userId: analyticsOptOut.userId })
    .from(analyticsOptOut)
    .where(eq(analyticsOptOut.userId, userId))
    .limit(1);
  return row !== undefined;
}

/** Whether the current request's browser asks not to be tracked; false outside a request. */
async function requestDeclines() {
  try {
    return declinesTracking(await headers());
  } catch {
    return false;
  }
}

/** After the response when there is one, so analytics never slows a request down. */
function later(work: () => Promise<void>) {
  try {
    after(work);
  } catch {
    // Outside a request (a background job): there's no response to wait for.
    void work();
  }
}

type ProductEvent = {
  event: string;
  /** Who did it; null when no person did (a payment provider's webhook). */
  userId: string | null;
  organizationId?: string;
  group?: Record<string, AnalyticsValue>;
  properties?: Record<string, AnalyticsValue>;
};

/** Sends a product event, unless analytics is off, the person opted out or declines tracking. */
export function trackProductEvent({
  event,
  userId,
  organizationId,
  group,
  properties,
}: ProductEvent) {
  if (!analyticsEnabled(env)) return;
  // Read now: request data can't be read once the response is on its way.
  const declines = requestDeclines();
  later(async () => {
    if (await declines) return;
    if (userId && (await hasOptedOut(userId))) return;
    const sent: AnalyticsEvent = {
      event,
      // Without a person, the organization stands in, so its group still gets the event.
      distinctId: userId ?? `organization:${organizationId}`,
      anonymous: false,
      organizationId,
      group,
      properties: properties ?? {},
      at: new Date(),
    };
    await track(sent, env);
  });
}

/** The recorded events analytics forwards, under its own names (listed in lib/events/listeners.ts). */
export const analyticsListener: EventListener = async (event) => {
  const common = { userId: event.actorId, organizationId: event.organizationId };
  switch (event.type) {
    case "member.joined":
      return trackProductEvent({
        ...common,
        event: "invitation_accepted",
        properties: { role: event.data?.role ?? null },
      });
    case "billing.subscriptionChanged":
      return trackProductEvent({
        ...common,
        event: "subscription_changed",
        group: { plan: event.data?.plan ?? null, status: event.data?.status ?? null },
        properties: { plan: event.data?.plan ?? null, status: event.data?.status ?? null },
      });
    case "project.created":
      return trackProductEvent({ ...common, event: "project_created" });
  }
};

/** Sign-ups and new organizations, which aren't recorded events (listed in lib/auth/extensions.ts). */
export const analyticsAuthExtension: AuthExtension = {
  userCreated: (user) => trackProductEvent({ event: "signed_up", userId: user.id }),
  organizationCreated: (organization, user) =>
    trackProductEvent({
      event: "organization_created",
      userId: user.id,
      organizationId: organization.id,
      group: { created_at: new Date().toISOString() },
    }),
};
