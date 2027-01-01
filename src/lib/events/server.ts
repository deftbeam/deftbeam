import "server-only";

import { headers } from "next/headers";

import { createLogger } from "@/lib/logger";

import { eventListeners, onBehalfSources } from "./listeners";
import type { AppEvent, OnBehalf } from "./types";

const log = createLogger("events");

/** The client's address from the request headers: the first X-Forwarded-For entry. */
export function clientIp(requestHeaders: Headers): string | null {
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || requestHeaders.get("x-real-ip") || null;
}

async function currentRequestIp() {
  try {
    return clientIp(await headers());
  } catch {
    // Outside a request (a background job): no address.
    return null;
  }
}

/**
 * Who, if anyone, acts on the signed-in person's behalf in this request: the first answer from
 * `onBehalfSources` (./listeners.ts). A source that fails is logged and skipped.
 */
export async function currentOnBehalf(): Promise<OnBehalf | undefined> {
  for (const source of onBehalfSources) {
    try {
      const found = await source();
      if (found) return found;
    } catch (error) {
      log.error("an on-behalf source failed", { error });
    }
  }
  return undefined;
}

/**
 * Records that something happened in an organization (see ./types.ts). Call it after the change
 * is saved, with the organization from requireOrg() and the person who did it. The request's IP
 * address is added unless `ip` is given, and who acts on the actor's behalf unless `onBehalf` is.
 * A listener that fails is logged and doesn't affect the caller or the other listeners.
 */
export async function recordEvent(
  event: Omit<AppEvent, "ip" | "at"> & { ip?: string | null },
): Promise<void> {
  if (eventListeners.length === 0) return;
  const recorded: AppEvent = {
    ...event,
    ip: event.ip === undefined ? await currentRequestIp() : event.ip,
    at: new Date(),
  };
  const onBehalf = event.onBehalf ?? (await currentOnBehalf());
  if (onBehalf) recorded.onBehalf = onBehalf;
  for (const listener of eventListeners) {
    try {
      await listener(recorded);
    } catch (error) {
      log.error("a listener failed", { type: event.type, error });
    }
  }
}
