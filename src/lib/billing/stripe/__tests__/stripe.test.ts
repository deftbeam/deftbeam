import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";

import {
  parseSalesPrices,
  planForPrice,
  type PriceIds,
  type SalesPrices,
} from "../../internal/price-ids";
import { createStripeProvider, previewFigures } from "../stripe";
import { CURRENCY } from "../../plans";
import { WebhookSignatureError } from "../../types";

const prices: PriceIds = {
  pro: { monthly: "price_pro_m", yearly: "price_pro_y" },
  business: { monthly: "price_biz_m", yearly: "price_biz_y" },
};
const webhookSecret = "whsec_test_secret";
const periodEnd = 1_800_000_000; // seconds, as Stripe sends them
const createdAt = 1_780_000_000;

function subscription(overrides: Partial<Stripe.Subscription> = {}) {
  return {
    id: "sub_1",
    object: "subscription",
    customer: "cus_1",
    created: createdAt,
    status: "active",
    metadata: { organizationId: "org_1" },
    cancel_at: null,
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      object: "list",
      data: [
        { id: "si_1", price: { id: "price_pro_y" }, quantity: 1, current_period_end: periodEnd },
      ],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

/** The one-time prices in the tests' Stripe catalog, in minor units, as checkout reads them back. */
const catalog: Record<string, number> = { price_credits: 500, pc: 500 };
const OTHER_CURRENCY = CURRENCY.toUpperCase() === "EUR" ? "usd" : "eur";

function catalogPrice(id: string, overrides: Partial<Stripe.Price> = {}) {
  return {
    id,
    unit_amount: catalog[id] ?? null,
    currency: CURRENCY.toLowerCase(),
    type: "one_time",
    ...overrides,
  } as Stripe.Response<Stripe.Price>;
}

/** Stubs Stripe's price lookup with the tests' catalog. */
function stubCatalog(stripe: Stripe) {
  return vi.spyOn(stripe.prices, "retrieve").mockImplementation(async (id) => catalogPrice(id));
}

/** Stubs what a customer has at Stripe: its subscriptions and its open checkouts. */
function stubCustomer(
  stripe: Stripe,
  subscriptions: Stripe.Subscription[] = [],
  sessions: Partial<Stripe.Checkout.Session>[] = [],
) {
  vi.spyOn(stripe.subscriptions, "list").mockResolvedValue({ data: subscriptions } as never);
  const listSessions = vi
    .spyOn(stripe.checkout.sessions, "list")
    .mockResolvedValue({ data: sessions } as never);
  const expire = vi.spyOn(stripe.checkout.sessions, "expire").mockResolvedValue({} as never);
  return { listSessions, expire };
}

function setup(current = subscription(), salesPrices: SalesPrices = {}) {
  // A real Stripe client: signatures are checked by the SDK itself. Only the API calls are
  // stubbed (the current subscription, the catalog's prices), so the tests run offline.
  const stripe = new Stripe("sk_test_offline");
  const retrieve = vi
    .spyOn(stripe.subscriptions, "retrieve")
    .mockResolvedValue(current as Stripe.Response<Stripe.Subscription>);
  stubCustomer(stripe, [current]);
  stubCatalog(stripe);
  const provider = createStripeProvider({ stripe, webhookSecret, prices, salesPrices });

  async function deliver(type: string, object: object, secret = webhookSecret) {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
    const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret });
    return provider.parseWebhook(payload, new Headers({ "stripe-signature": signature }));
  }
  return { deliver, retrieve, provider, stripe };
}

describe("Stripe webhooks", () => {
  it("rejects a payload signed with the wrong secret", async () => {
    const { deliver } = setup();
    const refused = deliver("customer.subscription.updated", { id: "sub_1" }, "whsec_attacker");
    await expect(refused).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(refused).rejects.toThrow(/doesn't match STRIPE_WEBHOOK_SECRET/);
  });

  it("doesn't blame the secret for a signed payload it can't read", async () => {
    const { provider, stripe } = setup();
    const payload = "{ cut off";
    const signature = await stripe.webhooks.generateTestHeaderStringAsync({
      payload,
      secret: webhookSecret,
    });
    await expect(
      provider.parseWebhook(payload, new Headers({ "stripe-signature": signature })),
    ).rejects.toBeInstanceOf(SyntaxError);
  });

  it("rejects a payload without a signature", async () => {
    const { provider } = setup();
    const refused = provider.parseWebhook("{}", new Headers());
    await expect(refused).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(refused).rejects.toThrow(/no stripe-signature header/);
  });

  it("maps a subscription event using the subscription's current state", async () => {
    const { deliver, retrieve } = setup(subscription({ cancel_at_period_end: true }));
    const event = await deliver("customer.subscription.updated", {
      id: "sub_1",
      status: "incomplete",
    });

    expect(retrieve).toHaveBeenCalledWith("sub_1", expect.anything());
    expect(event).toEqual({
      id: "evt_1",
      type: "subscription.changed",
      subscription: {
        organizationId: "org_1",
        customerId: "cus_1",
        subscriptionId: "sub_1",
        createdAt: new Date(createdAt * 1000),
        plan: "pro",
        interval: "yearly",
        // From the current subscription, not the stale "incomplete" copy in the event.
        status: "active",
        currentPeriodEnd: new Date(periodEnd * 1000),
        cancelAt: new Date(periodEnd * 1000),
        quantity: 1,
        trialEnd: null,
      },
    });
  });

  it("maps a price of a plan sold by sales, at the interval Stripe bills it", async () => {
    // No plan is sold by sales by default, so this one exists only in the test.
    const salesPrices = { price_ent: "enterprise" } as unknown as SalesPrices;
    const item = {
      id: "si_1",
      price: { id: "price_ent", recurring: { interval: "year" } },
      quantity: 1,
      current_period_end: periodEnd,
    };
    const { deliver } = setup(
      subscription({ items: { data: [item] } as unknown as Stripe.Subscription["items"] }),
      salesPrices,
    );
    const event = await deliver("customer.subscription.updated", { id: "sub_1" });
    expect(event).toMatchObject({
      subscription: { plan: "enterprise", interval: "yearly" },
    });
  });

  it("maps any price of a product listed for a plan sold by sales", async () => {
    // A new deal is a new price on the Enterprise product, not a new settings entry.
    const salesPrices = { prod_ent: "enterprise" } as unknown as SalesPrices;
    const item = {
      id: "si_1",
      price: { id: "price_new_deal", product: "prod_ent", recurring: { interval: "month" } },
      quantity: 1,
      current_period_end: periodEnd,
    };
    const { deliver } = setup(
      subscription({ items: { data: [item] } as unknown as Stripe.Subscription["items"] }),
      salesPrices,
    );
    const event = await deliver("customer.subscription.updated", { id: "sub_1" });
    expect(event).toMatchObject({
      subscription: { plan: "enterprise", interval: "monthly" },
    });
  });

  it("fails loudly on a price that belongs to no plan", async () => {
    const { deliver } = setup(
      subscription({
        items: {
          data: [{ id: "si_1", price: { id: "price_x" }, current_period_end: periodEnd }],
        } as unknown as Stripe.Subscription["items"],
      }),
    );
    await expect(deliver("customer.subscription.updated", { id: "sub_1" })).rejects.toThrow(
      /unknown price/,
    );
  });

  it("finds the plan of a replaced price by its product", async () => {
    const onProduct = (metadata: Record<string, string>) =>
      subscription({
        items: {
          data: [
            {
              id: "si_1",
              price: {
                id: "price_retired",
                recurring: { interval: "year" },
                product: { id: "prod_1", metadata },
              },
              current_period_end: periodEnd,
            },
          ],
        } as unknown as Stripe.Subscription["items"],
      });
    const { deliver, retrieve } = setup(onProduct({ plan_id: "business" }));
    expect(await deliver("customer.subscription.updated", { id: "sub_1" })).toMatchObject({
      subscription: { plan: "business", interval: "yearly" },
    });
    expect(retrieve).toHaveBeenCalledWith("sub_1", { expand: ["items.data.price.product"] });

    // A plan the app doesn't have is still an error, not a guess.
    const unknown = setup(onProduct({ plan_id: "gold" }));
    await expect(unknown.deliver("customer.subscription.updated", { id: "sub_1" })).rejects.toThrow(
      /unknown price/,
    );
  });

  describe("when a customer has more than one subscription", () => {
    const older = subscription({ id: "sub_old", created: createdAt - 100 });
    const newer = subscription({ id: "sub_new" });

    async function eventAbout(asked: Stripe.Subscription, listed: Stripe.Subscription[]) {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { deliver, retrieve, stripe } = setup(asked);
      stubCustomer(stripe, listed);
      retrieve.mockImplementation((async (id: string) =>
        [asked, ...listed].find((s) => s.id === id)) as never);
      const event = await deliver("customer.subscription.updated", { id: asked.id });
      return event.type === "subscription.changed" ? event.subscription.subscriptionId : event;
    }

    it("stores the newest that gives access, whichever the event is about", async () => {
      expect(await eventAbout(older, [older, newer])).toBe("sub_new");
      expect(await eventAbout(newer, [older, newer])).toBe("sub_new");
    });

    it("goes back to the older one when the newer ends", async () => {
      expect(await eventAbout({ ...newer, status: "canceled" }, [older])).toBe("sub_old");
      expect(await eventAbout(older, [older, { ...newer, status: "incomplete" }])).toBe("sub_old");
    });

    it("leaves another organization's subscription out", async () => {
      const others = { ...newer, metadata: { organizationId: "org_2" } };
      expect(await eventAbout(older, [older, others])).toBe("sub_old");
    });
  });

  it("maps a deleted subscription to its canceled state", async () => {
    const { deliver } = setup(subscription({ status: "canceled" }));
    const event = await deliver("customer.subscription.deleted", { id: "sub_1" });
    expect(event).toMatchObject({
      type: "subscription.changed",
      subscription: { status: "canceled" },
    });
  });

  it("links the customer from a completed subscription checkout", async () => {
    const { deliver } = setup();
    const event = await deliver("checkout.session.completed", {
      mode: "subscription",
      client_reference_id: "org_1",
      customer: "cus_1",
    });
    expect(event).toEqual({
      id: "evt_1",
      type: "checkout.completed",
      organizationId: "org_1",
      customerId: "cus_1",
    });
  });

  function paymentSession(overrides: Partial<Stripe.Checkout.Session> = {}) {
    return {
      id: "cs_1",
      object: "checkout.session",
      mode: "payment",
      payment_status: "paid",
      customer: "cus_1",
      amount_total: 550,
      total_details: { amount_discount: 0, amount_shipping: 0, amount_tax: 50 },
      currency: "usd",
      metadata: { organizationId: "org_1", product: "credits", units: "10000" },
      ...overrides,
    } as unknown as Stripe.Response<Stripe.Checkout.Session>;
  }

  it("records a paid one-time purchase from the session's current state", async () => {
    const { deliver, stripe } = setup();
    const retrieve = vi
      .spyOn(stripe.checkout.sessions, "retrieve")
      .mockResolvedValue(paymentSession());
    // The event's copy says unpaid; the session read back says paid.
    const event = await deliver("checkout.session.completed", {
      id: "cs_1",
      mode: "payment",
      payment_status: "unpaid",
    });
    expect(retrieve).toHaveBeenCalledWith("cs_1");
    expect(event).toEqual({
      id: "evt_1",
      type: "purchase.completed",
      purchaseId: "cs_1",
      organizationId: "org_1",
      customerId: "cus_1",
      product: "credits",
      units: 10_000,
      paid: { amountCents: 500, currency: "USD" },
    });
  });

  it("records a purchase a promotion code made free", async () => {
    const { deliver, stripe } = setup();
    vi.spyOn(stripe.checkout.sessions, "retrieve").mockResolvedValue(
      paymentSession({
        payment_status: "no_payment_required",
        amount_total: 0,
        total_details: { amount_discount: 500, amount_shipping: 0, amount_tax: 0 },
      }),
    );
    expect(
      await deliver("checkout.session.completed", { id: "cs_1", mode: "payment" }),
    ).toMatchObject({
      type: "purchase.completed",
      purchaseId: "cs_1",
      units: 10_000,
      paid: { amountCents: 0, currency: "USD" },
    });
  });

  it("waits for a purchase that isn't paid yet, then records it when payment succeeds", async () => {
    const { deliver, stripe } = setup();
    const retrieve = vi
      .spyOn(stripe.checkout.sessions, "retrieve")
      .mockResolvedValue(paymentSession({ payment_status: "unpaid" }));
    expect(
      await deliver("checkout.session.completed", { id: "cs_1", mode: "payment" }),
    ).toMatchObject({
      type: "ignored",
    });
    retrieve.mockResolvedValue(paymentSession());
    expect(
      await deliver("checkout.session.async_payment_succeeded", { id: "cs_1", mode: "payment" }),
    ).toMatchObject({ type: "purchase.completed", purchaseId: "cs_1" });
  });

  /** Stubs the charge, its checkout sessions and (optionally) a dispute, as Stripe returns them. */
  function refundSetup({
    charge = {},
    sessions = [paymentSession()],
    dispute,
  }: {
    charge?: Partial<Stripe.Charge>;
    sessions?: Stripe.Checkout.Session[];
    dispute?: Partial<Stripe.Dispute>;
  } = {}) {
    const context = setup();
    const { stripe } = context;
    vi.spyOn(stripe.charges, "retrieve").mockResolvedValue({
      id: "ch_1",
      object: "charge",
      refunded: true,
      payment_intent: "pi_1",
      ...charge,
    } as unknown as Stripe.Response<Stripe.Charge>);
    const list = vi.spyOn(stripe.checkout.sessions, "list").mockResolvedValue({
      data: sessions,
    } as unknown as Stripe.Response<Stripe.ApiList<Stripe.Checkout.Session>>);
    vi.spyOn(stripe.disputes, "retrieve").mockResolvedValue({
      id: "dp_1",
      object: "dispute",
      status: "lost",
      charge: "ch_1",
      ...dispute,
    } as unknown as Stripe.Response<Stripe.Dispute>);
    return { ...context, list };
  }

  const refunded = {
    id: "evt_1",
    type: "purchase.refunded",
    purchaseId: "cs_1",
    organizationId: "org_1",
    product: "credits",
    units: 10000,
    paid: { amountCents: 500, currency: "USD" },
  };

  it("takes back a one-time purchase refunded in full, found through its payment", async () => {
    const { deliver, list } = refundSetup();
    // The event's copy says not refunded; the charge read back says it is.
    const event = await deliver("charge.refunded", { id: "ch_1", refunded: false });
    expect(list).toHaveBeenCalledWith({ payment_intent: "pi_1", limit: 1 });
    expect(event).toEqual({ ...refunded, reason: "refund" });
  });

  it("ignores partial refunds and refunds of subscription payments", async () => {
    expect(
      await refundSetup({ charge: { refunded: false } }).deliver("charge.refunded", { id: "ch_1" }),
    ).toMatchObject({ type: "ignored" });
    // A subscription's payment has no one-time checkout session.
    expect(
      await refundSetup({ sessions: [] }).deliver("charge.refunded", { id: "ch_1" }),
    ).toMatchObject({ type: "ignored" });
    expect(
      await refundSetup({
        sessions: [paymentSession({ mode: "subscription" })],
      }).deliver("charge.refunded", { id: "ch_1" }),
    ).toMatchObject({ type: "ignored" });
  });

  it("takes back a purchase whose dispute was lost, and nothing for one won", async () => {
    // Disputing doesn't refund the charge, so only the dispute's outcome matters.
    expect(
      await refundSetup({ charge: { refunded: false } }).deliver("charge.dispute.closed", {
        id: "dp_1",
      }),
    ).toEqual({ ...refunded, reason: "chargeback" });
    expect(
      await refundSetup({ dispute: { status: "won" } }).deliver("charge.dispute.closed", {
        id: "dp_1",
      }),
    ).toMatchObject({ type: "ignored" });
  });

  it("ignores a payment session without the app's metadata", async () => {
    const { deliver, stripe } = setup();
    vi.spyOn(stripe.checkout.sessions, "retrieve").mockResolvedValue(
      paymentSession({ metadata: { organizationId: "org_1", product: "credits", units: "0" } }),
    );
    expect(
      await deliver("checkout.session.completed", { id: "cs_1", mode: "payment" }),
    ).toMatchObject({
      type: "ignored",
    });
  });

  it("opens a one-time checkout for a product with its Stripe price", async () => {
    const { provider, stripe } = setup();
    const create = vi.spyOn(stripe.checkout.sessions, "create").mockResolvedValue({
      url: "https://checkout.stripe.test/cs_1",
    } as Stripe.Response<Stripe.Checkout.Session>);
    const input = {
      organizationId: "org_1",
      email: "ada@example.com",
      customerId: null,
      locale: "en",
      successUrl: "https://app.test/ok",
      cancelUrl: "https://app.test/back",
    };
    await provider.createPurchaseCheckout!({
      ...input,
      product: {
        id: "credits",
        units: 10_000,
        priceCents: 500,
        priceIds: { stripe: "price_credits" },
      },
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        line_items: [{ price: "price_credits", quantity: 1 }],
        allow_promotion_codes: true,
        client_reference_id: "org_1",
        metadata: { organizationId: "org_1", product: "credits", units: "10000" },
      }),
    );
    await expect(
      provider.createPurchaseCheckout!({
        ...input,
        product: { id: "credits", units: 10_000, priceCents: 500 },
      }),
    ).rejects.toThrow("No Stripe price");
  });

  describe("one-time checkout reads its price first", () => {
    const input = {
      organizationId: "org_1",
      email: "ada@example.com",
      customerId: null,
      locale: "en",
      successUrl: "https://app.test/ok",
      cancelUrl: "https://app.test/back",
    };
    const credits = {
      id: "credits",
      units: 10_000,
      priceCents: 500,
      priceIds: { stripe: "price_credits" },
    };

    function purchaseSetup() {
      const { provider, stripe } = setup();
      const create = vi.spyOn(stripe.checkout.sessions, "create").mockResolvedValue({
        url: "https://checkout.stripe.test/cs_1",
      } as Stripe.Response<Stripe.Checkout.Session>);
      const lookup = vi.mocked(stripe.prices.retrieve);
      return { provider, create, lookup };
    }

    it("opens no checkout when Stripe's price isn't the one-time price shown", async () => {
      const { provider, create, lookup } = purchaseSetup();
      const buy = () => provider.createPurchaseCheckout!({ ...input, product: credits });
      lookup.mockResolvedValueOnce(catalogPrice("price_credits", { unit_amount: 5_000 }));
      await expect(buy()).rejects.toThrow(
        "The price price_credits configured for credits bills 5000",
      );
      lookup.mockResolvedValueOnce(catalogPrice("price_credits", { currency: OTHER_CURRENCY }));
      await expect(buy()).rejects.toThrow(`bills 500 ${OTHER_CURRENCY.toUpperCase()} minor units`);
      lookup.mockResolvedValueOnce(catalogPrice("price_credits", { unit_amount: null }));
      await expect(buy()).rejects.toThrow("has no fixed amount");
      lookup.mockResolvedValueOnce(catalogPrice("price_credits", { unit_amount: -500 }));
      await expect(buy()).rejects.toThrow("has no fixed amount");
      lookup.mockResolvedValueOnce(catalogPrice("price_credits", { type: "recurring" }));
      await expect(buy()).rejects.toThrow("is a recurring price");
      expect(create).not.toHaveBeenCalled();

      await buy();
      expect(lookup).toHaveBeenLastCalledWith("price_credits");
      expect(create).toHaveBeenCalledTimes(1);
    });

    it("explains a price Stripe can't find, and passes other lookup failures through", async () => {
      const { provider, create, lookup } = purchaseSetup();
      const buy = () => provider.createPurchaseCheckout!({ ...input, product: credits });
      const missing = Object.assign(new Error("No such price: 'price_credits'"), {
        type: "StripeInvalidRequestError",
        code: "resource_missing",
        param: "id",
      });
      lookup.mockRejectedValueOnce(missing);
      await expect(buy()).rejects.toThrow(
        /^Stripe refused the price price_credits: No such price: 'price_credits' Run pnpm billing:setup/,
      );
      // A restricted key without price access: not the price's fault, so no billing:setup advice.
      const denied = Object.assign(new Error("The provided key does not have access"), {
        type: "StripePermissionError",
      });
      lookup.mockRejectedValueOnce(denied);
      await expect(buy()).rejects.toBe(denied);
      const outage = new Error("connect ETIMEDOUT");
      lookup.mockRejectedValueOnce(outage);
      await expect(buy()).rejects.toBe(outage);
      expect(create).not.toHaveBeenCalled();
    });
  });

  it("adds a charge to the subscription's next invoice, once per key", async () => {
    const { provider, stripe } = setup();
    // What lets a failed charge be retried (BillingProvider.idempotentCharges).
    expect(provider.idempotentCharges).toBe(true);
    const create = vi
      .spyOn(stripe.invoiceItems, "create")
      .mockResolvedValue({} as Stripe.Response<Stripe.InvoiceItem>);
    await provider.chargeOnNextInvoice!({
      subscriptionId: "sub_1",
      customerId: "cus_1",
      description: "API requests beyond the plan, October 2026",
      quantity: 3,
      unitAmountCents: 100,
      idempotencyKey: "usage-org_1-apiRequests-2026-10",
    });
    expect(create).toHaveBeenCalledWith(
      {
        customer: "cus_1",
        subscription: "sub_1",
        // The copy's own currency (config/plans.ts), whatever it is.
        currency: CURRENCY.toLowerCase(),
        amount: 300,
        description: "API requests beyond the plan, October 2026",
      },
      { idempotencyKey: "usage-org_1-apiRequests-2026-10" },
    );
  });

  it("finds the organization of a failed invoice payment", async () => {
    const { deliver, retrieve } = setup();
    const event = await deliver("invoice.payment_failed", {
      parent: { subscription_details: { subscription: "sub_1" } },
    });
    expect(retrieve).toHaveBeenCalledWith("sub_1", expect.anything());
    expect(event).toEqual({ id: "evt_1", type: "payment.failed", organizationId: "org_1" });
  });

  it("doesn't report a plan change waiting for its payment as a failed one", async () => {
    const invoice = {
      billing_reason: "subscription_update",
      parent: { subscription_details: { subscription: "sub_1" } },
    };
    expect(await setup().deliver("invoice.payment_failed", invoice)).toEqual({
      id: "evt_1",
      type: "ignored",
      providerType: "invoice.payment_failed",
    });
    // Changed in Stripe's dashboard, which can leave the subscription itself unpaid.
    const unpaid = setup(subscription({ status: "past_due" }));
    expect(await unpaid.deliver("invoice.payment_failed", invoice)).toMatchObject({
      type: "payment.failed",
    });
  });

  it("ignores event types the app doesn't use", async () => {
    const { deliver } = setup();
    expect(await deliver("customer.created", {})).toEqual({
      id: "evt_1",
      type: "ignored",
      providerType: "customer.created",
    });
  });

  it("fails loudly on a price that isn't configured", async () => {
    const unknown = subscription({
      items: { data: [{ price: { id: "price_other" }, current_period_end: periodEnd }] },
    } as unknown as Partial<Stripe.Subscription>);
    const { deliver } = setup(unknown);
    // The message names the price and where to add it, so the log alone is enough to fix it.
    await expect(deliver("customer.subscription.updated", { id: "sub_1" })).rejects.toThrow(
      /unknown price, price_other: .*STRIPE_PRICE_\*/,
    );
  });

  it("fails loudly on a subscription created outside the app", async () => {
    const { deliver } = setup(subscription({ metadata: {} }));
    await expect(deliver("customer.subscription.created", { id: "sub_1" })).rejects.toThrow(
      /organizationId/,
    );
  });
});

describe("Stripe trials and quantities", () => {
  const trialEnd = 1_790_000_000;
  const items = (quantity: number) =>
    ({
      object: "list",
      data: [{ id: "si_1", price: { id: "price_biz_m" }, quantity, current_period_end: trialEnd }],
    }) as unknown as Stripe.Subscription["items"];

  it("maps a trial: trialing, with its end date", async () => {
    const { deliver } = setup(
      subscription({ status: "trialing", trial_end: trialEnd, items: items(3) }),
    );
    const event = await deliver("customer.subscription.created", { id: "sub_1" });
    expect(event).toMatchObject({
      subscription: {
        plan: "business",
        status: "trialing",
        trialEnd: new Date(trialEnd * 1000),
        quantity: 3,
      },
    });
  });

  it("maps a converted trial: active, keeping when the trial ended", async () => {
    const { deliver } = setup(subscription({ status: "active", trial_end: trialEnd }));
    const event = await deliver("customer.subscription.updated", { id: "sub_1" });
    expect(event).toMatchObject({
      subscription: { status: "active", trialEnd: new Date(trialEnd * 1000), cancelAt: null },
    });
  });

  it("maps a trial canceled before it ends: access until the trial's end, then canceled", async () => {
    const canceling = setup(
      subscription({
        status: "trialing",
        trial_end: trialEnd,
        cancel_at_period_end: true,
        items: items(1),
      }),
    );
    expect(await canceling.deliver("customer.subscription.updated", { id: "sub_1" })).toMatchObject(
      { subscription: { status: "trialing", cancelAt: new Date(trialEnd * 1000) } },
    );

    const ended = setup(subscription({ status: "canceled", trial_end: trialEnd }));
    expect(await ended.deliver("customer.subscription.deleted", { id: "sub_1" })).toMatchObject({
      subscription: { status: "canceled" },
    });
  });

  it("maps a changed quantity", async () => {
    const { deliver } = setup(subscription({ items: items(7) }));
    const event = await deliver("customer.subscription.updated", { id: "sub_1" });
    expect(event).toMatchObject({ subscription: { quantity: 7 } });
  });

  it("starts checkout with the quantity, and the trial only when there is one", async () => {
    const { provider, stripe } = setup();
    const create = vi
      .spyOn(stripe.checkout.sessions, "create")
      .mockResolvedValue({ url: "https://checkout.stripe.test/s" } as never);
    const input = {
      organizationId: "org_1",
      email: "owner@example.com",
      customerId: null,
      plan: "business" as const,
      interval: "monthly" as const,
      locale: "en",
      successUrl: "https://app.example.com/settings/billing?checkout=success",
      cancelUrl: "https://app.example.com/settings/billing",
    };

    await provider.createCheckout({ ...input, quantity: 5, trialDays: 14 });
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_biz_m", quantity: 5 }],
        subscription_data: { metadata: { organizationId: "org_1" }, trial_period_days: 14 },
      }),
    );

    await provider.createCheckout({ ...input, quantity: 1, trialDays: 0 });
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ subscription_data: { metadata: { organizationId: "org_1" } } }),
    );
  });

  describe("for an organization that already has a customer", () => {
    const input = {
      organizationId: "org_1",
      email: "owner@example.com",
      customerId: "cus_1",
      plan: "pro" as const,
      interval: "monthly" as const,
      quantity: 1,
      trialDays: 0,
      locale: "en",
      successUrl: "https://app.example.com/settings/billing?checkout=success",
      cancelUrl: "https://app.example.com/settings/billing",
    };
    function opening(...stubs: [Stripe.Subscription[]?, Partial<Stripe.Checkout.Session>[]?]) {
      const { provider, stripe } = setup();
      const create = vi
        .spyOn(stripe.checkout.sessions, "create")
        .mockResolvedValue({ url: "https://checkout.stripe.test/s" } as never);
      return { provider, create, ...stubCustomer(stripe, ...stubs) };
    }

    it("makes the customer with the organization on it", async () => {
      const { provider, stripe } = setup();
      const create = vi
        .spyOn(stripe.customers, "create")
        .mockResolvedValue({ id: "cus_9" } as never);
      const made = { organizationId: "org_1", name: "Acme", email: "owner@example.com" };
      expect(await provider.createCustomer!(made)).toBe("cus_9");
      expect(create).toHaveBeenCalledWith({
        name: "Acme",
        email: "owner@example.com",
        metadata: { organizationId: "org_1" },
      });
    });

    it("closes its open subscription checkouts first, and only those", async () => {
      const { provider, create, expire } = opening(
        [],
        [
          { id: "cs_open", mode: "subscription", client_reference_id: "org_1" },
          { id: "cs_credits", mode: "payment", client_reference_id: "org_1" },
          { id: "cs_other", mode: "subscription", client_reference_id: "org_2" },
        ],
      );
      // Paid or expired between the list and this call.
      expire.mockRejectedValueOnce({ type: "StripeInvalidRequestError" });
      expect(await provider.createCheckout(input)).toEqual({
        url: "https://checkout.stripe.test/s",
      });
      expect(expire.mock.calls.map(([id]) => id)).toEqual(["cs_open"]);
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_1" }));
    });

    it("opens nothing while a checkout may still be open", async () => {
      const { provider, create, expire } = opening(
        [],
        [{ id: "cs_open", mode: "subscription", client_reference_id: "org_1" }],
      );
      expire.mockRejectedValueOnce({ type: "StripeConnectionError" });
      await expect(provider.createCheckout(input)).rejects.toMatchObject({
        type: "StripeConnectionError",
      });
      expect(create).not.toHaveBeenCalled();
    });

    it("never sells a second subscription: it goes back to the one just paid", async () => {
      const { provider, create, listSessions } = opening([subscription()]);
      listSessions
        .mockResolvedValueOnce({ data: [] } as never)
        .mockResolvedValueOnce({ data: [{ id: "cs_paid" }] } as never);
      expect(await provider.createCheckout(input)).toEqual({
        url: `${input.successUrl}&checkout_id=cs_paid`,
      });
      expect(create).not.toHaveBeenCalled();
    });
  });

  it("says which price Stripe refused and what to run, keeping Stripe's error as the cause", async () => {
    const { provider, stripe } = setup();
    const refusal = Object.assign(
      new Error(
        "Price `price_biz_m` is not available to be purchased because its product is not active.",
      ),
      { type: "StripeInvalidRequestError", param: "line_items[0][price]" },
    );
    vi.spyOn(stripe.checkout.sessions, "create").mockRejectedValue(refusal);
    const checkout = provider.createCheckout({
      organizationId: "org_1",
      email: "owner@example.com",
      customerId: null,
      plan: "business",
      interval: "monthly",
      locale: "en",
      quantity: 1,
      trialDays: 0,
      successUrl: "https://app.example.com/settings/billing?checkout=success",
      cancelUrl: "https://app.example.com/settings/billing",
    });
    await expect(checkout).rejects.toThrow(
      /^Stripe refused the price price_biz_m: Price .* not active\. Run pnpm billing:setup/,
    );
    await expect(checkout).rejects.toMatchObject({ cause: refusal });

    // Anything else (a network error, a bad key) arrives as Stripe said it.
    const outage = new Error("connect ETIMEDOUT");
    vi.spyOn(stripe.checkout.sessions, "create").mockRejectedValue(outage);
    await expect(
      provider.createCheckout({
        organizationId: "org_1",
        email: "owner@example.com",
        customerId: null,
        plan: "pro",
        interval: "monthly",
        locale: "en",
        quantity: 1,
        trialDays: 0,
        successUrl: "https://app.example.com/settings/billing",
        cancelUrl: "https://app.example.com/settings/billing",
      }),
    ).rejects.toBe(outage);
  });

  it("returns from checkout with the checkout's ID, for reading it back", async () => {
    const { provider, stripe } = setup();
    const create = vi
      .spyOn(stripe.checkout.sessions, "create")
      .mockResolvedValue({ url: "https://checkout.stripe.test/s" } as never);
    await provider.createCheckout({
      organizationId: "org_1",
      email: "owner@example.com",
      customerId: null,
      plan: "pro",
      interval: "monthly",
      locale: "en",
      quantity: 1,
      trialDays: 0,
      successUrl: "https://app.example.com/settings/billing?checkout=success",
      cancelUrl: "https://app.example.com/settings/billing",
    });
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        success_url:
          "https://app.example.com/settings/billing?checkout=success&checkout_id={CHECKOUT_SESSION_ID}",
      }),
    );
  });

  it("reads back the subscription of a complete checkout, and nothing before", async () => {
    const { provider, stripe, retrieve } = setup();
    const read = vi.spyOn(stripe.checkout.sessions, "retrieve");

    read.mockResolvedValueOnce({
      mode: "subscription",
      status: "complete",
      subscription: "sub_1",
    } as never);
    expect(await provider.readCheckout!("cs_1")).toMatchObject({
      organizationId: "org_1",
      subscriptionId: "sub_1",
    });
    expect(retrieve).toHaveBeenCalledWith("sub_1", expect.anything());

    read.mockResolvedValueOnce({
      mode: "subscription",
      status: "open",
      subscription: null,
    } as never);
    expect(await provider.readCheckout!("cs_2")).toBeNull();
    read.mockResolvedValueOnce({
      mode: "payment",
      status: "complete",
      subscription: null,
    } as never);
    expect(await provider.readCheckout!("cs_3")).toBeNull();
  });

  describe("with Stripe Tax (STRIPE_TAX)", () => {
    const checkout = {
      organizationId: "org_1",
      email: "owner@example.com",
      locale: "en",
      successUrl: "https://app.example.com/settings/billing?checkout=success",
      cancelUrl: "https://app.example.com/settings/billing",
    };
    const credits = { id: "credits", units: 10_000, priceCents: 500, priceIds: { stripe: "pc" } };

    function taxSetup(tax: boolean) {
      const stripe = new Stripe("sk_test_offline");
      const create = vi
        .spyOn(stripe.checkout.sessions, "create")
        .mockResolvedValue({ url: "https://checkout.stripe.test/s" } as never);
      stubCatalog(stripe);
      const provider = createStripeProvider({ stripe, webhookSecret, prices, tax });
      return { provider, create };
    }

    it("calculates tax from a required billing address and asks for a tax ID", async () => {
      const { provider, create } = taxSetup(true);
      const expected = {
        automatic_tax: { enabled: true },
        billing_address_collection: "required",
        tax_id_collection: { enabled: true },
      };
      await provider.createCheckout({
        ...checkout,
        customerId: null,
        plan: "pro",
        interval: "yearly",
        quantity: 1,
        trialDays: 0,
      });
      expect(create).toHaveBeenLastCalledWith(expect.objectContaining(expected));
      expect(create.mock.lastCall?.[0]).not.toHaveProperty("customer_update");

      await provider.createPurchaseCheckout!({ ...checkout, customerId: null, product: credits });
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...expected, mode: "payment" }),
      );
    });

    it("updates an existing customer's address and name from what they enter", async () => {
      const { provider, create } = taxSetup(true);
      await provider.createPurchaseCheckout!({
        ...checkout,
        customerId: "cus_1",
        product: credits,
      });
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          customer: "cus_1",
          customer_update: { address: "auto", name: "auto" },
        }),
      );
    });

    it("leaves checkout as it was while off", async () => {
      const { provider, create } = taxSetup(false);
      await provider.createPurchaseCheckout!({
        ...checkout,
        customerId: "cus_1",
        product: credits,
      });
      const params = create.mock.lastCall?.[0];
      for (const key of [
        "automatic_tax",
        "billing_address_collection",
        "tax_id_collection",
        "customer_update",
      ]) {
        expect(params).not.toHaveProperty(key);
      }
    });
  });

  it("updates the quantity of the subscription's item, prorated", async () => {
    const { provider, stripe } = setup(subscription({ items: items(2) }));
    const update = vi.spyOn(stripe.subscriptions, "update").mockResolvedValue({} as never);
    await provider.updateQuantity({
      subscription: {
        organizationId: "org_1",
        customerId: "cus_1",
        subscriptionId: "sub_1",
        plan: "business",
        interval: "monthly",
        status: "active",
        currentPeriodEnd: null,
        cancelAt: null,
        quantity: 2,
        trialEnd: null,
      },
      quantity: 3,
    });
    expect(update).toHaveBeenCalledWith("sub_1", {
      items: [{ id: "si_1", quantity: 3 }],
      proration_behavior: "create_prorations",
    });
  });
});

describe("planForPrice", () => {
  it("finds the plan and interval of a configured price", () => {
    expect(planForPrice(prices, "price_biz_m")).toEqual({ plan: "business", interval: "monthly" });
    expect(planForPrice(prices, "price_nope")).toBeNull();
  });
});

describe("parseSalesPrices", () => {
  it("reads nothing from an empty value", () => {
    expect(parseSalesPrices(undefined)).toEqual({});
    expect(parseSalesPrices(" ")).toEqual({});
  });

  it("refuses malformed entries and plans that aren't sold by sales", () => {
    expect(parseSalesPrices("price_1")).toBeNull();
    expect(parseSalesPrices("price_1=pro")).toBeNull();
    expect(parseSalesPrices("price_1=nope")).toBeNull();
    expect(parseSalesPrices("price_1=a=b")).toBeNull();
  });
});

describe("Stripe plan changes in the app", () => {
  const change = {
    subscriptionId: "sub_1",
    plan: "business",
    interval: "yearly",
    quantity: 3,
    billing: "now",
  } as const;

  it("moves the item to the new price and quantity, billed as the policy says", async () => {
    for (const [billing, proration] of [
      ["now", "always_invoice"],
      ["nextInvoice", "create_prorations"],
      ["none", "none"],
    ] as const) {
      const { stripe, provider } = setup();
      const update = vi
        .spyOn(stripe.subscriptions, "update")
        .mockResolvedValue(subscription() as Stripe.Response<Stripe.Subscription>);
      await provider.planChange!.apply({ ...change, billing });
      expect(update).toHaveBeenCalledWith("sub_1", {
        items: [{ id: "si_1", price: "price_biz_y", quantity: 3 }],
        proration_behavior: proration,
        // Charged now: the change waits until it's paid, rather than leaving it unpaid.
        ...(billing === "now"
          ? { payment_behavior: "pending_if_incomplete", expand: ["latest_invoice"] }
          : {}),
      });
    }
  });

  it("returns the invoice's page when the bank asks for a confirmation or declines", async () => {
    const { stripe, provider } = setup();
    const update = vi.spyOn(stripe.subscriptions, "update");
    const answer = (latest_invoice: Partial<Stripe.Invoice> | string) =>
      update.mockResolvedValueOnce(
        subscription({
          pending_update: { expires_at: periodEnd } as Stripe.Subscription.PendingUpdate,
          latest_invoice: latest_invoice as Stripe.Invoice,
        }) as Stripe.Response<Stripe.Subscription>,
      );

    answer({ id: "in_1", hosted_invoice_url: "https://invoice.stripe.test/in_1" });
    expect(await provider.planChange!.apply(change)).toEqual({
      paymentUrl: "https://invoice.stripe.test/in_1",
    });

    // With no page to pay on it's an error, never taken for a change that was made.
    answer({ id: "in_1", hosted_invoice_url: null });
    await expect(provider.planChange!.apply(change)).rejects.toThrow("no payment page");
  });

  it("returns nothing to pay when the change was made", async () => {
    const { stripe, provider } = setup();
    vi.spyOn(stripe.subscriptions, "update").mockResolvedValue(
      subscription({ pending_update: null }) as Stripe.Response<Stripe.Subscription>,
    );
    expect(await provider.planChange!.apply(change)).toBeUndefined();
  });

  it("releases a change scheduled earlier, which the person's choice replaces", async () => {
    const { stripe, provider } = setup(subscription({ schedule: "sub_sched_1" }));
    const release = vi
      .spyOn(stripe.subscriptionSchedules, "release")
      .mockResolvedValue({} as Stripe.Response<Stripe.SubscriptionSchedule>);
    vi.spyOn(stripe.subscriptions, "update").mockResolvedValue(
      subscription() as Stripe.Response<Stripe.Subscription>,
    );
    await provider.planChange!.apply(change);
    expect(release).toHaveBeenCalledWith("sub_sched_1");
  });

  it("previews with the same item and proration, changing nothing", async () => {
    const { stripe, provider } = setup();
    const createPreview = vi.spyOn(stripe.invoices, "createPreview").mockResolvedValue({
      currency: "usd",
      total: 34_000,
      period_end: 0,
      lines: { data: [{ amount: 36_000 }, { amount: -2_000 }] },
    } as unknown as Stripe.Response<Stripe.Invoice>);
    vi.spyOn(stripe.prices, "retrieve").mockResolvedValue({
      unit_amount: 12_000,
    } as Stripe.Response<Stripe.Price>);
    const update = vi.spyOn(stripe.subscriptions, "update");

    const preview = await provider.planChange!.preview(change);
    expect(createPreview).toHaveBeenCalledWith({
      subscription: "sub_1",
      subscription_details: {
        items: [{ id: "si_1", price: "price_biz_y", quantity: 3 }],
        proration_behavior: "always_invoice",
      },
    });
    expect(preview).toMatchObject({ currency: "USD", chargedNow: 36_000, creditedNow: 2_000 });
    // The next payment: three members on the yearly price, when the period ends.
    expect(preview.next?.amount).toBe(36_000);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("previewFigures", () => {
  const line = (amount: number, proration: boolean) =>
    ({ amount, parent: { subscription_item_details: { proration } } }) as Stripe.InvoiceLineItem;
  const invoice = (lines: Stripe.InvoiceLineItem[], total: number) =>
    ({
      currency: "usd",
      total,
      period_end: 1_800_000_000,
      lines: { data: lines },
    }) as unknown as Stripe.Invoice;
  const next = { amount: 1_900, date: new Date(0) };

  it("billed now: the whole invoice, charges and credits", () => {
    expect(
      previewFigures(invoice([line(2_400, true), line(-1_900, true)], 500), "now", next),
    ).toEqual({ currency: "USD", chargedNow: 2_400, creditedNow: 1_900, next });
  });

  it("on the next invoice: only the prorations, and that invoice's total as the next payment", () => {
    const figures = previewFigures(
      invoice([line(-1_000, true), line(1_900, false)], 900),
      "nextInvoice",
      next,
    );
    expect(figures).toEqual({
      currency: "USD",
      chargedNow: 0,
      creditedNow: 1_000,
      next: { amount: 900, date: new Date(1_800_000_000 * 1000) },
    });
  });

  it("in a trial: nothing now, and the new plan's price at the trial's end as the next payment", () => {
    // Stripe's preview of a change billed nothing covers only that change: $0, dated today.
    const figures = previewFigures(invoice([], 0), "none", next);
    expect(figures).toEqual({ currency: "USD", chargedNow: 0, creditedNow: 0, next });
  });
});
