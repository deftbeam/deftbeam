import "server-only";

import { analyticsListener } from "@/lib/analytics/server";

import type { EventListener, OnBehalfSource } from "./types";

/** Features that receive every recorded event, in order (see ./types.ts). */
export const eventListeners: EventListener[] = [analyticsListener];

/**
 * Asked, in order, who is acting on the actor's behalf in the request recording an event (the
 * first answer wins): for a feature that lets one person act as another. Notifications stay unread
 * meanwhile. Empty by default.
 */
export const onBehalfSources: OnBehalfSource[] = [];
