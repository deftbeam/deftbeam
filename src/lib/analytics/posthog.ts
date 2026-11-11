import type { AnalyticsEvent } from "./types";

// PostHog over its documented capture API (https://posthog.com/docs/api/capture): one POST per
// event with the project key, no SDK. Plain TypeScript with no `server-only`: jobs can send too.

const TIMEOUT_MS = 3_000;

/** The organization, as PostHog's group type (group analytics). */
const GROUP_TYPE = "organization";

/** The capture requests for one event: the event itself, then any group update it carries. */
export function posthogBodies(event: AnalyticsEvent, key: string) {
  const properties: Record<string, unknown> = {
    ...event.properties,
    // Events are sent from the server, whose address isn't the visitor's: no location from it.
    $geoip_disable: true,
  };
  if (event.anonymous) properties.$process_person_profile = false;
  else if (event.organizationId) properties.$groups = { [GROUP_TYPE]: event.organizationId };

  const bodies: Record<string, unknown>[] = [
    {
      api_key: key,
      event: event.event,
      distinct_id: event.distinctId,
      properties,
      timestamp: event.at.toISOString(),
    },
  ];
  if (event.organizationId && event.group) {
    bodies.push({
      api_key: key,
      event: "$groupidentify",
      distinct_id: event.distinctId,
      properties: {
        $group_type: GROUP_TYPE,
        $group_key: event.organizationId,
        $group_set: event.group,
        $geoip_disable: true,
      },
      timestamp: event.at.toISOString(),
    });
  }
  return bodies;
}

/** Sends one event; throws when PostHog doesn't accept it. */
export async function sendToPosthog(event: AnalyticsEvent, key: string, host: string) {
  const url = new URL("/i/v0/e/", host);
  for (const body of posthogBodies(event, key)) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
  }
}
