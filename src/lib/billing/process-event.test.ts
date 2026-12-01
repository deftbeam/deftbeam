import { describe, expect, it } from "vitest";

import {
  processBillingEvent,
  shouldOverwriteSubscription,
  type BillingStore,
  type BillingStoreTx,
} from "./process-event";
import type { BillingEvent, SubscriptionSnapshot } from "./types";

type Account = { provider: string; customerId: string | null } & Partial<SubscriptionSnapshot>;

/** An in-memory store with real transaction semantics: a failed transaction leaves no trace. */
function memoryStore(organizations: string[], options: { failSaves?: number } = {}) {
  const state = {
    events: new Map<string, { type: string; provider: string }>(),
    accounts: new Map<string, Account>(),
    purchases: new Map<
      string,
      { organizationId: string; product: string; units: number; refunded?: "refund" | "chargeback" }
    >(),
  };
  let failuresLeft = options.failSaves ?? 0;

  const store: BillingStore = {
    async transaction(work) {
      const draft = {
        events: new Map(state.events),
        accounts: new Map(state.accounts),
        purchases: new Map(state.purchases),
      };
      const tx: BillingStoreTx = {
        async recordEvent({ id, type, provider }) {
          if (draft.events.has(id)) return false;
          draft.events.set(id, { type, provider });
          return true;
        },
        async organizationExists(id) {
          return organizations.includes(id);
        },
        async saveSubscription(provider, subscription) {
          if (failuresLeft > 0) {
            failuresLeft -= 1;
            throw new Error("database unavailable");
          }
          draft.accounts.set(subscription.organizationId, { provider, ...subscription });
        },
        async saveCustomer(provider, organizationId, customerId) {
          const existing = draft.accounts.get(organizationId);
          draft.accounts.set(organizationId, { ...existing, provider, customerId });
        },
        async recordPurchase({ purchaseId, organizationId, product, units }) {
          if (!draft.purchases.has(purchaseId)) {
            draft.purchases.set(purchaseId, { organizationId, product, units });
          }
        },
        async refundPurchase({ purchaseId, organizationId, product, units, reason }) {
          const existing = draft.purchases.get(purchaseId);
          if (existing?.refunded) return;
          draft.purchases.set(purchaseId, {
            ...(existing ?? { organizationId, product, units }),
            refunded: reason,
          });
        },
      };
      const result = await work(tx);
      state.events = draft.events;
      state.accounts = draft.accounts;
      state.purchases = draft.purchases;
      return result;
    },
  };
  return { store, state };
}

const subscription: SubscriptionSnapshot = {
  organizationId: "org_1",
  customerId: "cus_1",
  subscriptionId: "sub_1",
  plan: "pro",
  interval: "monthly",
  status: "active",
  currentPeriodEnd: new Date("2026-11-28T00:00:00Z"),
  cancelAt: null,
  quantity: 1,
  trialEnd: null,
};

const changed = (id: string, overrides: Partial<SubscriptionSnapshot> = {}): BillingEvent => ({
  id,
  type: "subscription.changed",
  subscription: { ...subscription, ...overrides },
});

describe("processBillingEvent", () => {
  it("saves a subscription change", async () => {
    const { store, state } = memoryStore(["org_1"]);
    expect(await processBillingEvent(changed("evt_1"), "stripe", store)).toEqual({
      status: "processed",
    });
    expect(state.accounts.get("org_1")).toMatchObject({ plan: "pro", status: "active" });
  });

  it("skips a duplicate delivery of the same event", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(changed("evt_1"), "stripe", store);
    // A later event cancels the subscription...
    await processBillingEvent(changed("evt_2", { status: "canceled" }), "stripe", store);
    // ...then the provider redelivers the first one. It must not resurrect the subscription.
    expect(await processBillingEvent(changed("evt_1"), "stripe", store)).toEqual({
      status: "duplicate",
    });
    expect(state.accounts.get("org_1")?.status).toBe("canceled");
    expect(state.events.size).toBe(2);
  });

  it("rolls back a failed event so the provider's retry is processed", async () => {
    const { store, state } = memoryStore(["org_1"], { failSaves: 1 });
    await expect(processBillingEvent(changed("evt_1"), "stripe", store)).rejects.toThrow(
      "database unavailable",
    );
    expect(state.events.has("evt_1")).toBe(false);

    expect(await processBillingEvent(changed("evt_1"), "stripe", store)).toEqual({
      status: "processed",
    });
    expect(state.accounts.get("org_1")?.status).toBe("active");
  });

  it("links the customer when checkout completes", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(
      { id: "evt_1", type: "checkout.completed", organizationId: "org_1", customerId: "cus_9" },
      "stripe",
      store,
    );
    expect(state.accounts.get("org_1")).toMatchObject({ customerId: "cus_9" });
  });

  it("asks for a notification on a failed payment, once", async () => {
    const { store } = memoryStore(["org_1"]);
    const failed: BillingEvent = { id: "evt_1", type: "payment.failed", organizationId: "org_1" };
    expect(await processBillingEvent(failed, "stripe", store)).toEqual({
      status: "processed",
      notify: { type: "payment.failed", organizationId: "org_1" },
    });
    expect(await processBillingEvent(failed, "stripe", store)).toEqual({ status: "duplicate" });
  });

  it("ignores events for an organization that no longer exists, and records them", async () => {
    const { store, state } = memoryStore([]);
    const result = await processBillingEvent(changed("evt_1"), "stripe", store);
    expect(result).toMatchObject({ status: "ignored" });
    expect(state.events.has("evt_1")).toBe(true);
    expect(state.accounts.size).toBe(0);
  });

  it("ignores event types the app doesn't use without touching the store", async () => {
    const { store, state } = memoryStore(["org_1"]);
    const result = await processBillingEvent(
      { id: "evt_1", type: "ignored", providerType: "customer.created" },
      "stripe",
      store,
    );
    expect(result).toMatchObject({ status: "ignored" });
    expect(state.events.size).toBe(0);
  });

  const purchase = (id: string, purchaseId = "cs_1"): BillingEvent => ({
    id,
    type: "purchase.completed",
    purchaseId,
    organizationId: "org_1",
    customerId: "cus_7",
    product: "credits",
    units: 10_000,
  });

  it("records a purchase and links its customer", async () => {
    const { store, state } = memoryStore(["org_1"]);
    expect(await processBillingEvent(purchase("evt_1"), "stripe", store)).toEqual({
      status: "processed",
    });
    expect([...state.purchases.values()]).toEqual([
      { organizationId: "org_1", product: "credits", units: 10_000 },
    ]);
    expect(state.accounts.get("org_1")).toMatchObject({ customerId: "cus_7" });
  });

  it("counts a purchase once, whether the same event or another one reports it again", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(purchase("evt_1"), "stripe", store);
    expect(await processBillingEvent(purchase("evt_1"), "stripe", store)).toEqual({
      status: "duplicate",
    });
    // Stripe's completed and async-payment-succeeded events can both report one paid session.
    await processBillingEvent(purchase("evt_2"), "stripe", store);
    expect(state.purchases.size).toBe(1);
    await processBillingEvent(purchase("evt_3", "cs_2"), "stripe", store);
    expect(state.purchases.size).toBe(2);
  });

  const refund = (id: string, reason: "refund" | "chargeback" = "refund"): BillingEvent => ({
    id,
    type: "purchase.refunded",
    purchaseId: "cs_1",
    organizationId: "org_1",
    product: "credits",
    units: 10_000,
    reason,
  });

  it("marks a refunded purchase, once", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(purchase("evt_1"), "stripe", store);
    expect(await processBillingEvent(refund("evt_2"), "stripe", store)).toEqual({
      status: "processed",
    });
    expect(state.purchases.get("cs_1")).toMatchObject({ units: 10_000, refunded: "refund" });
    expect(await processBillingEvent(refund("evt_2"), "stripe", store)).toEqual({
      status: "duplicate",
    });
    // A chargeback after a refund doesn't change what was recorded first.
    await processBillingEvent(refund("evt_3", "chargeback"), "stripe", store);
    expect(state.purchases.get("cs_1")?.refunded).toBe("refund");
  });

  it("keeps a refund that arrives before its purchase", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(refund("evt_2", "chargeback"), "stripe", store);
    await processBillingEvent(purchase("evt_1"), "stripe", store);
    expect(state.purchases.size).toBe(1);
    expect(state.purchases.get("cs_1")).toMatchObject({ refunded: "chargeback" });
  });

  it("ignores a refund for an organization that no longer exists", async () => {
    const { store, state } = memoryStore([]);
    expect(await processBillingEvent(refund("evt_2"), "stripe", store)).toMatchObject({
      status: "ignored",
    });
    expect(state.purchases.size).toBe(0);
  });
});

describe("shouldOverwriteSubscription", () => {
  it("refuses a canceled snapshot for a different subscription while another has access", () => {
    expect(
      shouldOverwriteSubscription(
        { subscriptionId: "sub_new", status: "active" },
        { subscriptionId: "sub_old", status: "canceled" },
      ),
    ).toBe(false);
    expect(
      shouldOverwriteSubscription(
        { subscriptionId: "sub_new", status: "active" },
        { subscriptionId: "sub_new", status: "canceled" },
      ),
    ).toBe(true);
    expect(
      shouldOverwriteSubscription(
        { subscriptionId: "sub_old", status: "canceled" },
        { subscriptionId: "sub_new", status: "active" },
      ),
    ).toBe(true);
    expect(
      shouldOverwriteSubscription(null, { subscriptionId: "sub_new", status: "canceled" }),
    ).toBe(true);
  });
});
