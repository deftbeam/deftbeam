import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";

import { planPrices } from "../../internal/catalog";
import { STRIPE_WEBHOOK_EVENTS } from "../events";
import { setUpStripe, type StripeSetupClient } from "../setup";

// The tests name their own product, so renaming it in config/site.ts (the first edit in a new
// copy) changes none of the keys below; the keys still follow whatever the name is.
vi.mock("../../../../config/site", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../config/site")>();
  return { ...actual, site: { ...actual.site, name: "Acme" } };
});
// The same for the prices and currency, which a copy sets in config/plans.ts early on too.
vi.mock("../../../../config/plans", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../config/plans")>();
  return {
    ...actual,
    CURRENCY: "USD",
    PLANS: {
      ...actual.PLANS,
      pro: { ...actual.PLANS.pro, price: { monthly: 1900, yearly: 19000 } },
      business: { ...actual.PLANS.business, price: { monthly: 4900, yearly: 49000 } },
    },
  };
});

/** An in-memory Stripe account with just what the setup uses, recording what it creates. */
function fakeStripe() {
  const prices: Stripe.Price[] = [];
  const products: Stripe.Product[] = [];
  const endpoints: Stripe.WebhookEndpoint[] = [];
  const portals: Stripe.BillingPortal.Configuration[] = [];
  const created: string[] = [];
  let next = 1;
  // Stripe returns the product's ID unless asked to expand it.
  const expanded = (price: Stripe.Price, expand: string[] | undefined) => {
    const product = products.find((p) => p.id === price.product);
    return expand?.some((path) => path.endsWith("product")) && product
      ? { ...price, product: { ...product } }
      : price;
  };

  const client: StripeSetupClient = {
    prices: {
      list: async ({ lookup_keys = [], expand }) => ({
        data: prices
          .filter((p) => p.active && p.lookup_key && lookup_keys.includes(p.lookup_key))
          .map((p) => expanded(p, expand)),
      }),
      create: async (params) => {
        if (params.lookup_key) {
          const holder = prices.find((p) => p.lookup_key === params.lookup_key);
          if (holder && !params.transfer_lookup_key) throw new Error("lookup key in use");
          if (holder) holder.lookup_key = null;
        }
        const price = {
          id: `price_${next++}`,
          active: true,
          currency: params.currency,
          unit_amount: params.unit_amount ?? null,
          lookup_key: params.lookup_key ?? null,
          product: params.product!,
          recurring: params.recurring
            ? { interval: params.recurring.interval, interval_count: 1 }
            : null,
        } as Stripe.Price;
        prices.push(price);
        created.push(`price ${params.lookup_key}`);
        return price;
      },
      retrieve: async (id, params) => {
        const price = prices.find((p) => p.id === id);
        if (!price) {
          throw Object.assign(new Error(`No such price: '${id}'`), { code: "resource_missing" });
        }
        return expanded(price, params?.expand);
      },
    },
    billingPortal: {
      configurations: {
        list: async () => ({ data: portals, has_more: false }),
        create: async (params) => {
          const portal = {
            id: `bpc_${next++}`,
            metadata: params.metadata ?? {},
            features: params.features,
          } as unknown as Stripe.BillingPortal.Configuration;
          portals.push(portal);
          created.push("portal");
          return portal;
        },
        update: async (id, params) => {
          const portal = portals.find((p) => p.id === id)!;
          Object.assign(portal, { features: params.features });
          return portal;
        },
      },
    },
    products: {
      list: async ({ active }) => ({
        data: products.filter((p) => active === undefined || p.active === active),
        has_more: false,
      }),
      create: async (params) => {
        const product = {
          id: `prod_${next++}`,
          active: true,
          name: params.name,
          metadata: params.metadata ?? {},
        } as Stripe.Product;
        products.push(product);
        created.push(`product ${params.name}`);
        return product;
      },
      update: async (id, params) => {
        const product = products.find((p) => p.id === id)!;
        Object.assign(product.metadata, params.metadata);
        return product;
      },
    },
    webhookEndpoints: {
      list: async () => ({ data: endpoints, has_more: false }),
      create: async (params) => {
        const endpoint = {
          id: `we_${next++}`,
          url: params.url,
          enabled_events: params.enabled_events,
          secret: "whsec_test",
        } as Stripe.WebhookEndpoint;
        endpoints.push(endpoint);
        created.push(`webhook ${params.url}`);
        return endpoint;
      },
    },
  };
  return { client, prices, products, portals, created };
}

/** Archives a product as the Dashboard does: its prices stay active and keep their lookup keys. */
function archiveProductOf(stripe: ReturnType<typeof fakeStripe>, lookupKey: string) {
  const price = stripe.prices.find((p) => p.lookup_key === lookupKey)!;
  stripe.products.find((p) => p.id === price.product)!.active = false;
  return price;
}

const catalog = planPrices();
const none = { replace: [] };

describe("setUpStripe", () => {
  it("creates a product per plan and a price per interval, each with its lookup key", async () => {
    const stripe = fakeStripe();
    const result = await setUpStripe(stripe.client, catalog, none);

    expect(stripe.created).toEqual([
      "product Acme Pro",
      "price acme_pro_monthly",
      "price acme_pro_yearly",
      "product Acme Business",
      "price acme_business_monthly",
      "price acme_business_yearly",
      "portal",
    ]);
    expect(result.prices.map((p) => [p.variable, p.status])).toEqual([
      ["STRIPE_PRICE_PRO_MONTHLY", "created"],
      ["STRIPE_PRICE_PRO_YEARLY", "created"],
      ["STRIPE_PRICE_BUSINESS_MONTHLY", "created"],
      ["STRIPE_PRICE_BUSINESS_YEARLY", "created"],
    ]);
    const yearly = stripe.prices.find((p) => p.lookup_key === "acme_pro_yearly")!;
    expect(yearly).toMatchObject({ unit_amount: 19000, currency: "usd" });
    expect(yearly.recurring?.interval).toBe("year");
    expect(result.differences).toEqual([]);
  });

  it("finds everything on a second run and creates nothing", async () => {
    const stripe = fakeStripe();
    const first = await setUpStripe(stripe.client, catalog, none);
    stripe.created.length = 0;

    const second = await setUpStripe(stripe.client, catalog, none);
    expect(stripe.created).toEqual([]);
    expect(second.prices.every((p) => p.status === "found")).toBe(true);
    expect(second.prices.map((p) => p.id)).toEqual(first.prices.map((p) => p.id));
  });

  it("writes the plan on each product, on ones made before it did too", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    const plans = () => stripe.products.map((product) => product.metadata.plan_id);
    expect(plans()).toEqual(["pro", "business"]);

    for (const product of stripe.products) delete product.metadata.plan_id;
    await setUpStripe(stripe.client, catalog, none);
    expect(plans()).toEqual(["pro", "business"]);
  });

  it("writes no plan on a product that sells two, or already names one", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    const [pro, business] = stripe.products;
    // One product for everything, as someone might make by hand.
    delete pro!.metadata.plan_id;
    for (const price of stripe.prices) price.product = pro!.id;
    business!.metadata.plan_id = "custom";
    await setUpStripe(stripe.client, catalog, none);
    expect(pro!.metadata).not.toHaveProperty("plan_id");
    expect(business!.metadata.plan_id).toBe("custom");
  });

  it("reports a price that differs from config/plans.ts, and replaces it only when asked", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    const old = stripe.prices.find((p) => p.lookup_key === "acme_pro_monthly")!;
    old.unit_amount = 1500;

    const reported = await setUpStripe(stripe.client, catalog, none);
    expect(reported.differences).toEqual([
      expect.objectContaining({
        variable: "STRIPE_PRICE_PRO_MONTHLY",
        id: old.id,
        provider: "USD 15.00 / month",
      }),
    ]);

    stripe.created.length = 0;
    const replaced = await setUpStripe(stripe.client, catalog, {
      replace: ["acme_pro_monthly"],
    });
    expect(stripe.created).toEqual(["price acme_pro_monthly"]);
    const entry = replaced.prices.find((p) => p.variable === "STRIPE_PRICE_PRO_MONTHLY")!;
    expect(entry.status).toBe("replaced");
    expect(entry.id).not.toBe(old.id);
    // The old price keeps its subscribers; the key moved to the new one.
    expect(old.lookup_key).toBeNull();
    expect(replaced.differences).toEqual([]);
  });

  it("creates the webhook endpoint with every event the app handles, once", async () => {
    const stripe = fakeStripe();
    const url = "https://app.example.com/api/billing/webhook";
    const first = await setUpStripe(stripe.client, catalog, { replace: [], webhookUrl: url });
    expect(first.webhook).toEqual({
      status: "created",
      url,
      variable: "STRIPE_WEBHOOK_SECRET",
      secret: "whsec_test",
    });
    const second = await setUpStripe(stripe.client, catalog, { replace: [], webhookUrl: url });
    expect(second.webhook).toMatchObject({ status: "exists", url });
    expect(stripe.created.filter((c) => c.startsWith("webhook"))).toHaveLength(1);
  });

  it("sets up the customer portal without plan switching, and keeps it up to date", async () => {
    const stripe = fakeStripe();
    const first = await setUpStripe(stripe.client, catalog, none);
    expect(first.portal).toMatchObject({
      status: "created",
      variable: "STRIPE_PORTAL_CONFIGURATION",
    });
    const { features } = stripe.portals[0]!;
    // Plans change in the app, which knows their order and the member count.
    expect(features.subscription_update).toEqual({ enabled: false });
    expect(features.subscription_cancel).toMatchObject({ enabled: true, mode: "at_period_end" });
    expect(features.payment_method_update).toEqual({ enabled: true });
    expect(features.invoice_history).toEqual({ enabled: true });

    const second = await setUpStripe(stripe.client, catalog, none);
    expect(second.portal).toEqual({ ...first.portal, status: "updated" });
    expect(stripe.portals).toHaveLength(1);
  });

  it("checks the price the environment names, which the app charges", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    // A price made by hand, as in a Dashboard: $12 a month where config/plans.ts says $19.
    const handMade = await stripe.client.prices.create({
      product: "prod_hand",
      currency: "usd",
      unit_amount: 1200,
      recurring: { interval: "month" },
    });

    const result = await setUpStripe(stripe.client, catalog, {
      replace: [],
      configured: { STRIPE_PRICE_PRO_MONTHLY: handMade.id },
    });
    expect(result.differences).toEqual([
      expect.objectContaining({
        variable: "STRIPE_PRICE_PRO_MONTHLY",
        id: handMade.id,
        provider: "USD 12.00 / month",
        configured: true,
      }),
    ]);
    // The portal offers no prices, so it's kept up to date either way.
    expect(result.portal).toMatchObject({ status: "updated" });
  });

  it("replaces the prices of an archived product and names the ones the environment still uses", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    // The case behind "price ... is not available ... because its product is not active".
    const monthly = archiveProductOf(stripe, "acme_pro_monthly");
    const yearly = stripe.prices.find((p) => p.lookup_key === "acme_pro_yearly")!;
    stripe.created.length = 0;

    const result = await setUpStripe(stripe.client, catalog, {
      replace: [],
      configured: { STRIPE_PRICE_PRO_MONTHLY: monthly.id, STRIPE_PRICE_PRO_YEARLY: yearly.id },
    });
    // A new product, since the archived one can't sell; Business is untouched.
    expect(stripe.created).toEqual([
      "product Acme Pro",
      "price acme_pro_monthly",
      "price acme_pro_yearly",
    ]);
    const now = (variable: string) => result.prices.find((p) => p.variable === variable)!;
    expect(now("STRIPE_PRICE_PRO_MONTHLY").status).toBe("replaced");
    expect(now("STRIPE_PRICE_BUSINESS_MONTHLY").status).toBe("found");
    expect(result.unusable).toEqual([
      {
        variable: "STRIPE_PRICE_PRO_MONTHLY",
        id: monthly.id,
        reason: "its product is archived",
        replacement: now("STRIPE_PRICE_PRO_MONTHLY").id,
      },
      {
        variable: "STRIPE_PRICE_PRO_YEARLY",
        id: yearly.id,
        reason: "its product is archived",
        replacement: now("STRIPE_PRICE_PRO_YEARLY").id,
      },
    ]);
    // The old prices keep their subscribers; the keys moved to the new ones.
    expect(monthly.lookup_key).toBeNull();

    // Once the environment names the new prices, a run finds everything and reports nothing.
    stripe.created.length = 0;
    const again = await setUpStripe(stripe.client, catalog, {
      replace: [],
      configured: {
        STRIPE_PRICE_PRO_MONTHLY: now("STRIPE_PRICE_PRO_MONTHLY").id,
        STRIPE_PRICE_PRO_YEARLY: now("STRIPE_PRICE_PRO_YEARLY").id,
      },
    });
    expect(stripe.created).toEqual([]);
    expect(again.unusable).toEqual([]);
  });

  it("names a configured price that's archived or isn't in this account, beside the one to use", async () => {
    const stripe = fakeStripe();
    const first = await setUpStripe(stripe.client, catalog, none);
    const idOf = (variable: string) => first.prices.find((p) => p.variable === variable)!.id;
    // An older price of the right amount, archived in the Dashboard.
    const archived = await stripe.client.prices.create({
      product: stripe.products[0]!.id,
      currency: "usd",
      unit_amount: 1900,
      recurring: { interval: "month" },
    });
    archived.active = false;

    const result = await setUpStripe(stripe.client, catalog, {
      replace: [],
      configured: {
        STRIPE_PRICE_PRO_MONTHLY: archived.id,
        // From another Stripe account, or test mode's under live keys.
        STRIPE_PRICE_PRO_YEARLY: "price_elsewhere",
        STRIPE_PRICE_BUSINESS_MONTHLY: idOf("STRIPE_PRICE_BUSINESS_MONTHLY"),
      },
    });
    expect(result.unusable).toEqual([
      {
        variable: "STRIPE_PRICE_PRO_MONTHLY",
        id: archived.id,
        reason: "the price is archived",
        replacement: idOf("STRIPE_PRICE_PRO_MONTHLY"),
      },
      {
        variable: "STRIPE_PRICE_PRO_YEARLY",
        id: "price_elsewhere",
        reason: "it isn't in this Stripe account",
        replacement: idOf("STRIPE_PRICE_PRO_YEARLY"),
      },
    ]);
    expect(result.differences).toEqual([]);
  });

  it("asks Stripe for at most 10 lookup keys at a time", async () => {
    const stripe = fakeStripe();
    const asked: number[] = [];
    const list = stripe.client.prices.list;
    stripe.client.prices.list = (params) => {
      asked.push(params.lookup_keys?.length ?? 0);
      return list(params);
    };
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...catalog[0]!,
      key: `acme_extra_${i}`,
      variable: `EXTRA_${i}`,
    }));
    await setUpStripe(stripe.client, many, none);
    expect(asked).toEqual([10, 2]);
  });
});

describe("STRIPE_WEBHOOK_EVENTS", () => {
  it("includes the subscription, checkout and failed payment events", () => {
    expect(STRIPE_WEBHOOK_EVENTS).toEqual(
      expect.arrayContaining([
        "checkout.session.completed",
        "customer.subscription.updated",
        "invoice.payment_failed",
      ]),
    );
  });
});
