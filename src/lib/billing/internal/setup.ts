// What `pnpm billing:setup` (scripts/billing-setup.mts) gets back from each provider's setup
// (stripe-setup.ts, ...). Plain TypeScript with relative imports, for the script.

import type { CatalogPrice } from "./catalog";

export type SetupOptions = {
  /** Catalog keys whose provider price differs from config/plans.ts and should be replaced. */
  replace: string[];
  /** Where to send webhooks; set up only when given. */
  webhookUrl?: string;
  /**
   * The price IDs the environment already names, by variable (STRIPE_PRICE_PRO_MONTHLY, ...):
   * what the app charges, which may not be the price this setup finds or creates.
   */
  configured?: Record<string, string | undefined>;
};

export type SetupResult = {
  /** Each price's variable, its ID and what happened to it. */
  prices: {
    price: CatalogPrice;
    variable: string;
    id: string;
    status: "found" | "created" | "replaced";
  }[];
  /**
   * Prices with another amount or interval than config/plans.ts; left as they are. `configured`: the
   * price the environment names, which the app charges.
   */
  differences: {
    price: CatalogPrice;
    variable: string;
    id: string;
    provider: string;
    configured?: boolean;
  }[];
  /**
   * Prices the environment names that checkout refuses: archived, under an archived or deleted
   * product, or not in this account. `replacement` is the price this run found or created for the
   * same plan; `--write` puts it in place of the unusable one.
   */
  unusable: { variable: string; id: string; reason: string; replacement: string }[];
  /** The provider's customer portal, set up for what the app leaves to it: its ID goes in `variable`. */
  portal?: { status: "created" | "updated"; id: string; variable: string };
  webhook?:
    | { status: "created"; url: string; variable: string; secret: string }
    /** Found already; `secret` when the provider shows it again (Paddle does, Stripe doesn't). */
    | { status: "exists"; url: string; variable: string; id: string; secret?: string };
};

/** A provider's setup, listed in setup-providers.ts. */
export type ProviderSetup = {
  /** The prefix of its variables: STRIPE gives STRIPE_PRICE_PRO_MONTHLY. */
  prefix: string;
  /** Live keys (real money): the script asks before going on, and only with --live. */
  isLive(env: Record<string, string | undefined>): boolean;
  /** Why it can't run with these variables (a missing key), or null. */
  missing(env: Record<string, string | undefined>): string | null;
  run(
    env: Record<string, string | undefined>,
    catalog: CatalogPrice[],
    options: SetupOptions,
  ): Promise<SetupResult>;
};
