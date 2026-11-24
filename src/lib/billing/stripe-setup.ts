import Stripe from "stripe";

import { describePrice, planPrices, type CatalogPrice } from "./catalog";
import type { ProviderSetup, SetupOptions, SetupResult } from "./setup";
import { STRIPE_WEBHOOK_EVENTS } from "./stripe-events";

// Stripe's part of `pnpm billing:setup`: finds each catalog price by its lookup key, or creates
// it (with its product, found by metadata or created), checks the prices the environment names,
// sets up the customer portal and the webhook endpoint. Safe to run again: nothing is created
// twice.

/** The parts of the Stripe client the setup uses (a fake one in the tests). */
export type StripeSetupClient = {
  prices: {
    list(params: Stripe.PriceListParams): PromiseLike<{ data: Stripe.Price[] }>;
    create(params: Stripe.PriceCreateParams): PromiseLike<Stripe.Price>;
    retrieve(id: string): PromiseLike<Stripe.Price>;
  };
  billingPortal: {
    configurations: {
      list(
        params: Stripe.BillingPortal.ConfigurationListParams,
      ): PromiseLike<{ data: Stripe.BillingPortal.Configuration[]; has_more: boolean }>;
      create(
        params: Stripe.BillingPortal.ConfigurationCreateParams,
      ): PromiseLike<Stripe.BillingPortal.Configuration>;
      update(
        id: string,
        params: Stripe.BillingPortal.ConfigurationUpdateParams,
      ): PromiseLike<Stripe.BillingPortal.Configuration>;
    };
  };
  products: {
    list(
      params: Stripe.ProductListParams,
    ): PromiseLike<{ data: Stripe.Product[]; has_more: boolean }>;
    create(params: Stripe.ProductCreateParams): PromiseLike<Stripe.Product>;
  };
  webhookEndpoints: {
    list(
      params: Stripe.WebhookEndpointListParams,
    ): PromiseLike<{ data: Stripe.WebhookEndpoint[]; has_more: boolean }>;
    create(params: Stripe.WebhookEndpointCreateParams): PromiseLike<Stripe.WebhookEndpoint>;
  };
};

/** Products this setup created carry their catalog key here. */
const PRODUCT_KEY = "catalog_key";

/** The portal configuration this setup manages carries this metadata, to be found again. */
const PORTAL_KEY = "managed_by";
const PORTAL_VALUE = "billing-setup";

/**
 * The customer portal's features, following the plan change policy
 * (src/lib/billing/plan-change-policy.ts): plans switch between the given prices, an upgrade is
 * invoiced and charged at once, a cheaper price or a shorter interval (a downgrade, yearly to
 * monthly) waits for the end of the paid period, a change during a trial keeps the trial, and
 * canceling takes effect at the period end. Quantities stay the app's (the member count).
 */
export function portalFeatures(
  products: { product: string; prices: string[] }[],
): Stripe.BillingPortal.ConfigurationCreateParams.Features {
  return {
    customer_update: { enabled: true, allowed_updates: ["email", "name", "address", "tax_id"] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ["price"],
      products,
      proration_behavior: "always_invoice",
      schedule_at_period_end: {
        conditions: [{ type: "decreasing_item_amount" }, { type: "shortening_interval" }],
      },
      trial_update_behavior: "continue_trial",
    },
  };
}

async function setUpPortal(
  client: StripeSetupClient,
  products: { product: string; prices: string[] }[],
) {
  const features = portalFeatures(products);
  let startingAfter: string | undefined;
  for (;;) {
    const page = await client.billingPortal.configurations.list({
      active: true,
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    const existing = page.data.find((config) => config.metadata?.[PORTAL_KEY] === PORTAL_VALUE);
    if (existing) {
      await client.billingPortal.configurations.update(existing.id, { features });
      return {
        status: "updated" as const,
        id: existing.id,
        variable: "STRIPE_PORTAL_CONFIGURATION",
      };
    }
    if (!page.has_more || !page.data.length) break;
    startingAfter = page.data.at(-1)!.id;
  }
  const created = await client.billingPortal.configurations.create({
    features,
    name: "Plans (pnpm billing:setup)",
    metadata: { [PORTAL_KEY]: PORTAL_VALUE },
  });
  return { status: "created" as const, id: created.id, variable: "STRIPE_PORTAL_CONFIGURATION" };
}

const productIdOf = (price: Stripe.Price) =>
  typeof price.product === "string" ? price.product : price.product.id;

function sameAsCatalog(price: Stripe.Price, wanted: CatalogPrice) {
  return (
    price.currency === "usd" &&
    price.unit_amount === wanted.amountCents &&
    (price.recurring?.interval ?? null) === wanted.interval &&
    (price.recurring?.interval_count ?? 1) === 1
  );
}

/** "$19.00 / month" for a Stripe price. */
function describeStripePrice(price: Stripe.Price) {
  const amount = `${price.currency.toUpperCase()} ${((price.unit_amount ?? 0) / 100).toFixed(2)}`;
  return `${amount}${price.recurring ? ` / ${price.recurring.interval_count > 1 ? `${price.recurring.interval_count} ` : ""}${price.recurring.interval}` : " once"}`;
}

async function findPrices(client: StripeSetupClient, keys: string[]) {
  const found = new Map<string, Stripe.Price>();
  // Stripe takes up to 10 lookup keys per request.
  for (let i = 0; i < keys.length; i += 10) {
    const { data } = await client.prices.list({
      lookup_keys: keys.slice(i, i + 10),
      active: true,
      limit: 100,
    });
    for (const price of data) if (price.lookup_key) found.set(price.lookup_key, price);
  }
  return found;
}

async function findProducts(client: StripeSetupClient) {
  const found = new Map<string, string>();
  let startingAfter: string | undefined;
  for (;;) {
    const page = await client.products.list({
      active: true,
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const product of page.data) {
      const key = product.metadata[PRODUCT_KEY];
      if (key && !found.has(key)) found.set(key, product.id);
    }
    if (!page.has_more || !page.data.length) return found;
    startingAfter = page.data.at(-1)!.id;
  }
}

async function setUpWebhook(client: StripeSetupClient, url: string) {
  let startingAfter: string | undefined;
  for (;;) {
    const page = await client.webhookEndpoints.list({
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    const existing = page.data.find((endpoint) => endpoint.url === url);
    // Stripe shows an endpoint's signing secret only when it's created.
    if (existing) {
      return { status: "exists" as const, url, variable: "STRIPE_WEBHOOK_SECRET", id: existing.id };
    }
    if (!page.has_more || !page.data.length) break;
    startingAfter = page.data.at(-1)!.id;
  }
  const endpoint = await client.webhookEndpoints.create({
    url,
    enabled_events: [...STRIPE_WEBHOOK_EVENTS],
    description: "Subscriptions and purchases (pnpm billing:setup)",
  });
  return {
    status: "created" as const,
    url,
    variable: "STRIPE_WEBHOOK_SECRET",
    secret: endpoint.secret!,
  };
}

export async function setUpStripe(
  client: StripeSetupClient,
  catalog: CatalogPrice[],
  { replace, webhookUrl, configured = {} }: SetupOptions,
): Promise<SetupResult> {
  const result: SetupResult = { prices: [], differences: [] };
  // The plans' prices the app charges (the environment's where it names one), by product, for
  // the customer portal's plan switching.
  const planKeys = new Set(planPrices().map((price) => price.key));
  const portalProducts = new Map<string, string[]>();
  const offer = (product: string, price: string) =>
    portalProducts.set(product, [...(portalProducts.get(product) ?? []), price]);
  const existing = await findPrices(
    client,
    catalog.map((price) => price.key),
  );
  const products = await findProducts(client);

  for (const wanted of catalog) {
    const variable = `STRIPE_PRICE_${wanted.variable}`;
    const found = existing.get(wanted.key);
    const replacing = found && !sameAsCatalog(found, wanted) && replace.includes(wanted.key);
    // The price the environment names is what the app charges: checked against plans.ts too,
    // since one made by hand can have any amount.
    const configuredId = configured[variable];
    const inUse =
      configuredId && configuredId !== found?.id
        ? await client.prices.retrieve(configuredId)
        : null;
    if (inUse && !sameAsCatalog(inUse, wanted)) {
      result.differences.push({
        price: wanted,
        variable,
        id: inUse.id,
        provider: describeStripePrice(inUse),
        configured: true,
      });
    }
    if (found && !replacing) {
      result.prices.push({ price: wanted, variable, id: found.id, status: "found" });
      if (!sameAsCatalog(found, wanted)) {
        result.differences.push({
          price: wanted,
          variable,
          id: found.id,
          provider: describeStripePrice(found),
        });
      }
      if (planKeys.has(wanted.key)) {
        const charged = inUse ?? found;
        offer(productIdOf(charged), charged.id);
      }
      continue;
    }

    let productId =
      products.get(wanted.product.key) ??
      (typeof found?.product === "string" ? found.product : found?.product.id);
    if (!productId) {
      const product = await client.products.create({
        name: wanted.product.name,
        ...(wanted.product.description ? { description: wanted.product.description } : {}),
        metadata: { [PRODUCT_KEY]: wanted.product.key },
      });
      productId = product.id;
      products.set(wanted.product.key, productId);
    }
    const created = await client.prices.create({
      product: productId,
      currency: "usd",
      unit_amount: wanted.amountCents,
      ...(wanted.interval ? { recurring: { interval: wanted.interval } } : {}),
      lookup_key: wanted.key,
      // A replacement takes the lookup key over from the old price, which keeps its subscribers.
      ...(replacing ? { transfer_lookup_key: true } : {}),
      nickname: `${wanted.product.name}, ${describePrice(wanted.amountCents, wanted.interval)}`,
    });
    result.prices.push({
      price: wanted,
      variable,
      id: created.id,
      status: replacing ? "replaced" : "created",
    });
    if (planKeys.has(wanted.key)) {
      if (inUse) offer(productIdOf(inUse), inUse.id);
      else offer(productId, created.id);
    }
  }

  // The portal lets customers move between the prices the app charges, so it's set up only once
  // they all match plans.ts: a wrong one (a one-time price, another amount) would be offered too,
  // or refused by Stripe.
  if (!result.differences.length) {
    result.portal = await setUpPortal(
      client,
      [...portalProducts].map(([product, prices]) => ({ product, prices })),
    );
  }
  if (webhookUrl) result.webhook = await setUpWebhook(client, webhookUrl);
  return result;
}

export const stripeSetup: ProviderSetup = {
  prefix: "STRIPE",
  isLive: (env) => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? ""),
  missing: (env) =>
    env.STRIPE_SECRET_KEY
      ? null
      : "STRIPE_SECRET_KEY is empty: copy the secret key from Stripe's Dashboard > Developers > API keys (test mode) into .env.",
  run: (env, catalog, options) =>
    setUpStripe(new Stripe(env.STRIPE_SECRET_KEY!), catalog, {
      ...options,
      configured: Object.fromEntries(
        catalog.map((price) => [
          `STRIPE_PRICE_${price.variable}`,
          env[`STRIPE_PRICE_${price.variable}`],
        ]),
      ),
    }),
};
