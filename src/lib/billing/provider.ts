import Stripe from "stripe";

import type { Env } from "@/lib/env/schema";

import { createLocalBilling } from "./local";
import { createNoBilling } from "./none";
import { parseSalesPrices } from "./internal/price-ids";
import { createStripeProvider, isStripeTestKey } from "./stripe/stripe";
import type { BillingProvider } from "./types";

// Builds the configured provider from an environment. Not `server-only`, so background jobs
// (which can run outside Next.js, in `pnpm jobs:work`) can use it too; app code calls
// billingProvider() in ./server, which caches one.

/** The local provider and its extra tools (test checkout and portal). */
export function createLocalBillingFromEnv(env: Env) {
  return createLocalBilling({ secret: env.BETTER_AUTH_SECRET, appUrl: env.NEXT_PUBLIC_APP_URL });
}

function stripeFromEnv(env: Env): BillingProvider {
  // env/schema.ts guarantees every STRIPE_* value is set when BILLING_PROVIDER=stripe.
  return createStripeProvider({
    stripe: new Stripe(env.STRIPE_SECRET_KEY!),
    webhookSecret: env.STRIPE_WEBHOOK_SECRET!,
    prices: {
      pro: { monthly: env.STRIPE_PRICE_PRO_MONTHLY!, yearly: env.STRIPE_PRICE_PRO_YEARLY! },
      business: {
        monthly: env.STRIPE_PRICE_BUSINESS_MONTHLY!,
        yearly: env.STRIPE_PRICE_BUSINESS_YEARLY!,
      },
    },
    // env/schema.ts refuses a value that doesn't parse.
    salesPrices: parseSalesPrices(env.STRIPE_SALES_PRICES) ?? {},
    tax: env.STRIPE_TAX,
    portalConfiguration: env.STRIPE_PORTAL_CONFIGURATION,
    testMode: isStripeTestKey(env.STRIPE_SECRET_KEY),
  });
}

/**
 * Every payment provider, by its BILLING_PROVIDER value. A provider added here also lists its
 * name and variables in an env module (see src/lib/env/module.ts).
 */
const PROVIDERS: Record<string, (env: Env) => BillingProvider> = {
  local: (env) => createLocalBillingFromEnv(env).provider,
  none: createNoBilling,
  stripe: stripeFromEnv,
};

export function createBillingProvider(env: Env): BillingProvider {
  const create = PROVIDERS[env.BILLING_PROVIDER];
  // env/schema.ts accepts only the names above, so this is a missed registration.
  if (!create) throw new Error(`No billing provider is registered as "${env.BILLING_PROVIDER}"`);
  return create(env);
}
