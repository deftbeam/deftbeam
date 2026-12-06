import { reportBrowserError } from "../monitoring/client";

/**
 * What hears about an error the browser's error pages catch (app/[locale]/error.tsx and
 * app/global-error.tsx). Error reporting (lib/monitoring) is the first; add your own here.
 */
export const browserErrorListeners: ((error: unknown) => void)[] = [reportBrowserError];
