import Stripe from "stripe";

import { describePrice, type CatalogPrice } from "./catalog";
import type { ProviderSetup, SetupOptions, SetupResult } from "./setup";
import { STRIPE_WEBHOOK_EVENTS } from "./stripe-events";

// Stripe's part of `pnpm billing:setup`: finds each catalog price by its lookup key, or creates
// it (with its product, found by metadata or created), and the webhook endpoint. Safe to run
// again: nothing is created twice.

/** The parts of the Stripe client the setup uses (a fake one in the tests). */
export type StripeSetupClient = {
  prices: {
    list(params: Stripe.PriceListParams): PromiseLike<{ data: Stripe.Price[] }>;
    create(params: Stripe.PriceCreateParams): PromiseLike<Stripe.Price>;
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
  { replace, webhookUrl }: SetupOptions,
): Promise<SetupResult> {
  const result: SetupResult = { prices: [], differences: [] };
  const existing = await findPrices(
    client,
    catalog.map((price) => price.key),
  );
  const products = await findProducts(client);

  for (const wanted of catalog) {
    const variable = `STRIPE_PRICE_${wanted.variable}`;
    const found = existing.get(wanted.key);
    const replacing = found && !sameAsCatalog(found, wanted) && replace.includes(wanted.key);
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
  run: (env, catalog, options) => setUpStripe(new Stripe(env.STRIPE_SECRET_KEY!), catalog, options),
};
