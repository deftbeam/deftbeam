import Stripe from "stripe";

import { describePrice, type CatalogPrice } from "../internal/catalog";
import { CURRENCY, currencyDigits, majorUnits } from "../plans";
import { PRODUCT_PLAN_KEY } from "../internal/price-ids";
import type { ProviderSetup, SetupOptions, SetupResult } from "../internal/setup";
import { STRIPE_WEBHOOK_EVENTS } from "./events";

// Stripe's part of `pnpm billing:setup`: finds each catalog price by its lookup key, or creates
// it (with its product, found by metadata or created), writes on each product the plan it sells, checks the prices the environment names,
// sets up the customer portal and the webhook endpoint. Safe to run again: nothing is created
// twice. A price under a product archived in the Dashboard can't be bought, so it's replaced and,
// when the environment names it, reported as unusable.

/** The parts of the Stripe client the setup uses (a fake one in the tests). */
export type StripeSetupClient = {
  prices: {
    list(params: Stripe.PriceListParams): PromiseLike<{ data: Stripe.Price[] }>;
    create(params: Stripe.PriceCreateParams): PromiseLike<Stripe.Price>;
    retrieve(id: string, params?: Stripe.PriceRetrieveParams): PromiseLike<Stripe.Price>;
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
    update(id: string, params: Stripe.ProductUpdateParams): PromiseLike<Stripe.Product>;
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
 * The customer portal's features: payment methods, invoices, billing details, and canceling at
 * the period end. Not plan switching: plans change in the app (the provider's `planChange`),
 * which follows the change policy (src/lib/billing/internal/plan-change-policy.ts). The portal decides
 * upgrade or downgrade by price at the current quantity, so it would put off a per-member plan
 * for a few members as a downgrade and price it for one.
 */
export function portalFeatures(): Stripe.BillingPortal.ConfigurationCreateParams.Features {
  return {
    customer_update: { enabled: true, allowed_updates: ["email", "name", "address", "tax_id"] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end", proration_behavior: "none" },
    subscription_update: { enabled: false },
  };
}

async function setUpPortal(client: StripeSetupClient) {
  const features = portalFeatures();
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

function sameAsCatalog(price: Stripe.Price, wanted: CatalogPrice) {
  return (
    price.currency === CURRENCY.toLowerCase() &&
    price.unit_amount === wanted.amountCents &&
    (price.recurring?.interval ?? null) === wanted.interval &&
    (price.recurring?.interval_count ?? 1) === 1
  );
}

/** "USD 19.00 / month" (or "JPY 1900 / month") for a Stripe price. */
function describeStripePrice(price: Stripe.Price) {
  const currency = price.currency.toUpperCase();
  const amount = `${currency} ${majorUnits(price.unit_amount ?? 0, currency).toFixed(currencyDigits(currency))}`;
  return `${amount}${price.recurring ? ` / ${price.recurring.interval_count > 1 ? `${price.recurring.interval_count} ` : ""}${price.recurring.interval}` : " once"}`;
}

/**
 * Why Stripe's checkout would refuse a price (read with its product expanded), or null. Archiving
 * a product in the Dashboard leaves its prices active and holding their lookup keys, yet nothing
 * under it can be bought ("its product is not active").
 */
function whyRefused(price: Stripe.Price): string | null {
  if (!price.active) return "the price is archived";
  const product = price.product;
  if (typeof product === "string") return null;
  if ("deleted" in product && product.deleted) return "its product was deleted";
  if (!product.active) return "its product is archived";
  return null;
}

/** A price the environment names, with its product; null when this account has no such price. */
async function retrieveNamed(client: StripeSetupClient, id: string) {
  try {
    return await client.prices.retrieve(id, { expand: ["product"] });
  } catch (error) {
    // Another account's price, or a test-mode price under live keys.
    if ((error as { code?: string }).code === "resource_missing") return null;
    throw error;
  }
}

async function findPrices(client: StripeSetupClient, keys: string[]) {
  const found = new Map<string, Stripe.Price>();
  // Stripe takes up to 10 lookup keys per request.
  for (let i = 0; i < keys.length; i += 10) {
    const { data } = await client.prices.list({
      lookup_keys: keys.slice(i, i + 10),
      active: true,
      limit: 100,
      expand: ["data.product"],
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
  const result: SetupResult = { prices: [], differences: [], unusable: [] };
  const existing = await findPrices(
    client,
    catalog.map((price) => price.key),
  );
  const products = await findProducts(client);
  const sold: { product: Stripe.Price["product"]; plan: string }[] = [];

  for (const wanted of catalog) {
    const variable = `STRIPE_PRICE_${wanted.variable}`;
    const found = existing.get(wanted.key);
    const configuredId = configured[variable];
    // The price the environment names is what the app charges, whatever the lookup key finds.
    const named =
      configuredId && configuredId !== found?.id
        ? await retrieveNamed(client, configuredId)
        : found;
    const id = await priceFor(client, products, result, wanted, variable, found, replace);

    if (wanted.product.plan) {
      for (const price of [found, named]) {
        if (price) sold.push({ product: price.product, plan: wanted.product.plan });
      }
    }

    if (!configuredId) continue;
    const refused = named ? whyRefused(named) : "it isn't in this Stripe account";
    if (refused) {
      if (configuredId !== id) {
        result.unusable.push({ variable, id: configuredId, reason: refused, replacement: id });
      }
    } else if (named && named.id !== found?.id && !sameAsCatalog(named, wanted)) {
      // One made by hand can have any amount.
      result.differences.push({
        price: wanted,
        variable,
        id: named.id,
        provider: describeStripePrice(named),
        configured: true,
      });
    }
  }

  await labelProducts(client, sold);
  result.portal = await setUpPortal(client);
  if (webhookUrl) result.webhook = await setUpWebhook(client, webhookUrl);
  return result;
}

/**
 * Writes the plan on products that don't say it yet: made before this setup wrote it, or by hand
 * in the Dashboard. The webhook reads it for subscribers whose price has been replaced since. A
 * product that already names a plan keeps it, and one that sells several can't name one.
 */
async function labelProducts(
  client: StripeSetupClient,
  sold: { product: Stripe.Price["product"]; plan: string }[],
) {
  const plans = new Map<string, Set<string>>();
  for (const { product, plan } of sold) {
    if (typeof product === "string" || ("deleted" in product && product.deleted)) continue;
    if (product.metadata?.[PRODUCT_PLAN_KEY]) continue;
    plans.set(product.id, (plans.get(product.id) ?? new Set()).add(plan));
  }
  for (const [id, [plan, another]] of plans) {
    if (plan && !another) {
      await client.products.update(id, { metadata: { [PRODUCT_PLAN_KEY]: plan } });
    }
  }
}

/**
 * The catalog price's ID: the one its lookup key finds, or a new one (also when the found one's
 * product is archived, or when asked to replace one whose amount differs from config/plans.ts).
 */
async function priceFor(
  client: StripeSetupClient,
  products: Map<string, string>,
  result: SetupResult,
  wanted: CatalogPrice,
  variable: string,
  found: Stripe.Price | undefined,
  replace: string[],
) {
  const refused = found ? whyRefused(found) : null;
  const replacing =
    found && (refused !== null || (!sameAsCatalog(found, wanted) && replace.includes(wanted.key)));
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
    return found.id;
  }

  // Only active products are listed (findProducts), so an archived one is never reused.
  let productId =
    products.get(wanted.product.key) ??
    (found && !refused
      ? typeof found.product === "string"
        ? found.product
        : found.product.id
      : undefined);
  if (!productId) {
    const product = await client.products.create({
      name: wanted.product.name,
      ...(wanted.product.description ? { description: wanted.product.description } : {}),
      metadata: {
        [PRODUCT_KEY]: wanted.product.key,
        ...(wanted.product.plan ? { [PRODUCT_PLAN_KEY]: wanted.product.plan } : {}),
      },
    });
    productId = product.id;
    products.set(wanted.product.key, productId);
  }
  const created = await client.prices.create({
    product: productId,
    currency: CURRENCY.toLowerCase(),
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
  return created.id;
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
