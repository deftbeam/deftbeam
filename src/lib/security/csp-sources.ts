import { cloudflareAnalyticsCsp } from "../analytics/csp";
import { captchaCsp } from "../auth/captcha/csp";
import { stripeCsp } from "../billing/stripe/csp";
import { monitoringCsp } from "../monitoring/csp";

import type { CspSource } from "./csp";

/**
 * Origins features add to the Content Security Policy (./csp.ts): a payment provider's checkout,
 * a storage service, a script from another site. A feature that loads anything from another
 * origin adds an entry here, or the browser blocks it. See docs/security.md.
 */
export const cspSources: CspSource[] = [
  stripeCsp,
  monitoringCsp,
  captchaCsp,
  cloudflareAnalyticsCsp,
];
