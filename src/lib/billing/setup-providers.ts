import type { ProviderSetup } from "./internal/setup";
import { stripeSetup } from "./stripe/setup";

/** What `pnpm billing:setup` can set up, by BILLING_PROVIDER. A payment module adds its own. */
export const SETUP_PROVIDERS: Record<string, ProviderSetup> = {
  stripe: stripeSetup,
};
