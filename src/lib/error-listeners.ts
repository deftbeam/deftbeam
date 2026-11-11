import type { ErrorListener } from "./errors";
import { reportToMonitoring } from "./monitoring";

/**
 * What hears about unexpected server and job errors (see ./errors.ts). Error reporting
 * (lib/monitoring) is the first; add your own, such as a chat alert, as entries here.
 */
export const errorListeners: ErrorListener[] = [reportToMonitoring];
