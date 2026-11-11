import type Stripe from "stripe";
import { describe, expect, it } from "vitest";

import { planPrices } from "./catalog";
import { STRIPE_WEBHOOK_EVENTS } from "./stripe-events";
import { setUpStripe, type StripeSetupClient } from "./stripe-setup";

/** An in-memory Stripe account with just what the setup uses, recording what it creates. */
function fakeStripe() {
  const prices: Stripe.Price[] = [];
  const products: Stripe.Product[] = [];
  const endpoints: Stripe.WebhookEndpoint[] = [];
  const created: string[] = [];
  let next = 1;

  const client: StripeSetupClient = {
    prices: {
      list: async ({ lookup_keys = [] }) => ({
        data: prices.filter((p) => p.active && p.lookup_key && lookup_keys.includes(p.lookup_key)),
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
    },
    products: {
      list: async () => ({ data: products, has_more: false }),
      create: async (params) => {
        const product = {
          id: `prod_${next++}`,
          name: params.name,
          metadata: params.metadata ?? {},
        } as Stripe.Product;
        products.push(product);
        created.push(`product ${params.name}`);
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
  return { client, prices, created };
}

const catalog = planPrices();
const none = { replace: [] };

describe("setUpStripe", () => {
  it("creates a product per plan and a price per interval, each with its lookup key", async () => {
    const stripe = fakeStripe();
    const result = await setUpStripe(stripe.client, catalog, none);

    expect(stripe.created).toEqual([
      "product Kitewell Pro",
      "price kitewell_pro_monthly",
      "price kitewell_pro_yearly",
      "product Kitewell Business",
      "price kitewell_business_monthly",
      "price kitewell_business_yearly",
    ]);
    expect(result.prices.map((p) => [p.variable, p.status])).toEqual([
      ["STRIPE_PRICE_PRO_MONTHLY", "created"],
      ["STRIPE_PRICE_PRO_YEARLY", "created"],
      ["STRIPE_PRICE_BUSINESS_MONTHLY", "created"],
      ["STRIPE_PRICE_BUSINESS_YEARLY", "created"],
    ]);
    const yearly = stripe.prices.find((p) => p.lookup_key === "kitewell_pro_yearly")!;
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

  it("reports a price that differs from plans.ts, and replaces it only when asked", async () => {
    const stripe = fakeStripe();
    await setUpStripe(stripe.client, catalog, none);
    const old = stripe.prices.find((p) => p.lookup_key === "kitewell_pro_monthly")!;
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
      replace: ["kitewell_pro_monthly"],
    });
    expect(stripe.created).toEqual(["price kitewell_pro_monthly"]);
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
      key: `kitewell_extra_${i}`,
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
