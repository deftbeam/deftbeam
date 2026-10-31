import "server-only";

import type { EventListener } from "./types";

/** Features that receive every recorded event, in order (see ./types.ts). */
export const eventListeners: EventListener[] = [];
