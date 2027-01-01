import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Env } from "../env/schema";
import { createLogger } from "../logger";

import { sendToPosthog } from "./posthog";
import { cleanProperties } from "./privacy";
import type { AnalyticsEvent } from "./types";

// Product analytics (docs/analytics.md): sends an event to the service ANALYTICS_PROVIDER names.
// The only code that talks to an analytics service. Plain TypeScript with no `server-only`: jobs
// can send events too.

export type { AnalyticsEvent } from "./types";

/** Where ANALYTICS_PROVIDER=outbox writes events; the end-to-end tests read them. */
export const ANALYTICS_OUTBOX_DIR = path.join(process.cwd(), ".outbox", "analytics");

const log = createLogger("analytics");

type AnalyticsEnv = Pick<Env, "ANALYTICS_PROVIDER" | "POSTHOG_KEY" | "POSTHOG_HOST">;

/** Whether anything is collected at all. */
export function analyticsEnabled(env: AnalyticsEnv) {
  // Empty or missing only in a build that doesn't check the environment (SKIP_ENV_VALIDATION).
  return Boolean(env.ANALYTICS_PROVIDER) && env.ANALYTICS_PROVIDER !== "none";
}

/**
 * Whether browsers report page views (ANALYTICS_PAGE_VIEWS). A build with SKIP_ENV_VALIDATION sees
 * the variable as text or not at all: unset means on, and any text but "true" means off.
 */
export function pageViewsEnabled(env: AnalyticsEnv & Pick<Env, "ANALYTICS_PAGE_VIEWS">) {
  const pageViews = String(env.ANALYTICS_PAGE_VIEWS ?? "").toLowerCase();
  return analyticsEnabled(env) && (pageViews === "" || pageViews === "true");
}

async function writeToOutbox(event: AnalyticsEvent) {
  await mkdir(ANALYTICS_OUTBOX_DIR, { recursive: true });
  const name = `${event.at.toISOString().replaceAll(":", "-")}-${crypto.randomUUID()}.json`;
  await writeFile(path.join(ANALYTICS_OUTBOX_DIR, name), JSON.stringify(event, null, 2));
}

/**
 * Sends one event. Never throws: an analytics service that's down or refuses an event mustn't
 * fail the request or job that caused it, so failures are only logged.
 */
export async function track(input: AnalyticsEvent, env: AnalyticsEnv) {
  if (!analyticsEnabled(env)) return;
  const event = {
    ...input,
    properties: cleanProperties(input.properties),
    group: input.group && cleanProperties(input.group),
  };
  try {
    if (env.ANALYTICS_PROVIDER === "outbox") await writeToOutbox(event);
    else if (env.ANALYTICS_PROVIDER === "posthog") {
      await sendToPosthog(event, env.POSTHOG_KEY!, env.POSTHOG_HOST);
    } else log.info("event", { event: event.event, properties: event.properties });
  } catch (error) {
    log.warn("couldn't send an analytics event", { event: event.event, error });
  }
}
