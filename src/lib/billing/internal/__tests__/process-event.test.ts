import { describe, expect, it } from "vitest";

import {
  AccountChangedError,
  processBillingEvent,
  shouldOverwriteSubscription,
  type BillingStore,
  type BillingStoreTx,
} from "../process-event";
import { accountAtProvider, trialDaysFor } from "../../entitlements";
import { PLANS } from "../../plans";
import type { BillingEvent, PaidAmount, SubscriptionSnapshot } from "../../types";

type Account = {
  provider: string;
  customerId: string | null;
  updatedAt?: Date;
} & Partial<SubscriptionSnapshot>;

/**
 * An in-memory store with real transaction semantics: a failed transaction leaves no trace. Its
 * writes behave like the database store's (./store.ts): a purchase is recorded once, its first
 * refund stays, a stale snapshot never replaces a subscription that has access, and a customer is
 * linked only to an account without a subscription or a customer of the same provider.
 * `failWrite`, when given, is asked before every write and fails the transaction when it says so.
 */
function memoryStore(
  organizations: string[],
  options: { failSaves?: number; failWrite?: () => boolean } = {},
) {
  const state = {
    events: new Map<string, { type: string; provider: string }>(),
    accounts: new Map<string, Account>(),
    purchases: new Map<
      string,
      {
        organizationId: string;
        product: string;
        units: number;
        paid: PaidAmount | null;
        refunded?: "refund" | "chargeback";
      }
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
      const write = () => {
        if (options.failWrite?.()) throw new Error("database unavailable");
      };
      const tx: BillingStoreTx = {
        async recordEvent({ id, type, provider }) {
          write();
          if (draft.events.has(id)) return false;
          draft.events.set(id, { type, provider });
          return true;
        },
        async organizationExists(id) {
          return organizations.includes(id);
        },
        async accountVersion(organizationId) {
          return draft.accounts.get(organizationId)?.updatedAt ?? null;
        },
        async saveSubscription(provider, subscription) {
          write();
          if (failuresLeft > 0) {
            failuresLeft -= 1;
            throw new Error("database unavailable");
          }
          const existing = draft.accounts.get(subscription.organizationId);
          if (
            !shouldOverwriteSubscription(
              existing && {
                subscriptionId: existing.subscriptionId ?? null,
                status: existing.status ?? null,
              },
              subscription,
            )
          ) {
            return false;
          }
          draft.accounts.set(subscription.organizationId, { provider, ...subscription });
          return true;
        },
        async saveCustomer(provider, organizationId, customerId) {
          write();
          const existing = draft.accounts.get(organizationId);
          if (existing?.subscriptionId != null) return;
          if (existing?.customerId != null && existing.provider === provider) return;
          draft.accounts.set(organizationId, { ...existing, provider, customerId });
        },
        async recordPurchase({ purchaseId, organizationId, product, units, paid }) {
          write();
          if (!draft.purchases.has(purchaseId)) {
            draft.purchases.set(purchaseId, { organizationId, product, units, paid });
          }
        },
        async refundPurchase({ purchaseId, organizationId, product, units, paid, reason }) {
          write();
          const existing = draft.purchases.get(purchaseId);
          if (existing?.refunded) return;
          draft.purchases.set(purchaseId, {
            ...(existing ?? { organizationId, product, units, paid }),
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

  it("writes nothing read before the account's last change, so it can be read again", async () => {
    const { store, state } = memoryStore(["org_1"]);
    // Noted before the provider was asked; the cancellation was stored before its answer came.
    const before = new Date(1);
    const canceled = { ...subscription, provider: "stripe", status: "canceled" };
    state.accounts.set("org_1", { ...canceled, updatedAt: new Date(2) });
    for (const readAgainst of [before, null]) {
      await expect(
        processBillingEvent(changed("evt_1"), "stripe", store, readAgainst),
      ).rejects.toThrow(AccountChangedError);
    }
    expect(state.accounts.get("org_1")?.status).toBe("canceled");
    // The event isn't taken for processed: read again, it's stored.
    expect(await processBillingEvent(changed("evt_1"), "stripe", store, new Date(2))).toEqual({
      status: "processed",
    });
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

  it("keeps the first customer when two checkouts start at once", async () => {
    const { store, state } = memoryStore(["org_1"]);
    for (const customerId of ["cus_first", "cus_second"]) {
      await processBillingEvent(
        {
          id: `customer_${customerId}`,
          type: "checkout.completed",
          organizationId: "org_1",
          customerId,
        },
        "stripe",
        store,
      );
    }
    expect(state.accounts.get("org_1")?.customerId).toBe("cus_first");
  });

  it("says an event was ignored when another subscription is kept", async () => {
    const { store, state } = memoryStore(["org_1"]);
    await processBillingEvent(changed("evt_1", { subscriptionId: "sub_new" }), "stripe", store);
    const ended = changed("evt_2", { subscriptionId: "sub_old", status: "canceled" });
    expect(await processBillingEvent(ended, "stripe", store)).toMatchObject({ status: "ignored" });
    expect(state.accounts.get("org_1")?.subscriptionId).toBe("sub_new");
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

  const paid: PaidAmount = { amountCents: 500, currency: "USD" };
  const purchase = (id: string, purchaseId = "cs_1"): BillingEvent => ({
    id,
    type: "purchase.completed",
    purchaseId,
    organizationId: "org_1",
    customerId: "cus_7",
    product: "credits",
    units: 10_000,
    paid,
  });

  it("records a purchase and links its customer", async () => {
    const { store, state } = memoryStore(["org_1"]);
    expect(await processBillingEvent(purchase("evt_1"), "stripe", store)).toEqual({
      status: "processed",
    });
    expect([...state.purchases.values()]).toEqual([
      { organizationId: "org_1", product: "credits", units: 10_000, paid },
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
    paid,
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
    expect(state.purchases.get("cs_1")).toMatchObject({ refunded: "chargeback", paid });
  });

  it("ignores a refund for an organization that no longer exists", async () => {
    const { store, state } = memoryStore([]);
    expect(await processBillingEvent(refund("evt_2"), "stripe", store)).toMatchObject({
      status: "ignored",
    });
    expect(state.purchases.size).toBe(0);
  });

  describe("after BILLING_PROVIDER is switched", () => {
    // What the local provider stored in development, on the database Stripe now uses.
    const localAccount: Account = {
      ...subscription,
      provider: "local",
      customerId: "local_cus_1",
      subscriptionId: "local_sub_1",
    };
    const withTrial = { ...PLANS.pro, trialDays: 14 };

    it.each(["active", "canceled"])(
      "leaves the previous provider's %s subscription whole when a purchase links a customer",
      async (status) => {
        const { store, state } = memoryStore(["org_1"]);
        const before = { ...localAccount, status };
        state.accounts.set("org_1", before);

        await processBillingEvent(purchase("evt_1"), "stripe", store);
        await processBillingEvent(
          { id: "evt_2", type: "checkout.completed", organizationId: "org_1", customerId: "cus_8" },
          "stripe",
          store,
        );

        const account = state.accounts.get("org_1");
        // Not a Stripe customer paired with the local subscription: checkout never sends
        // local_sub_1 to Stripe, the plan and the used trial stay, and the purchase still counts.
        expect(account).toEqual(before);
        expect(accountAtProvider(account, "stripe")).toBeNull();
        expect(trialDaysFor(withTrial, { subscriptionId: account?.subscriptionId ?? null })).toBe(
          0,
        );
        expect(state.purchases.size).toBe(1);
      },
    );

    it("takes over an account the previous provider stored without a subscription", async () => {
      const { store, state } = memoryStore(["org_1"]);
      state.accounts.set("org_1", { provider: "local", customerId: "local_cus_1" });

      await processBillingEvent(purchase("evt_1"), "stripe", store);

      const account = state.accounts.get("org_1");
      expect(account).toEqual({ provider: "stripe", customerId: "cus_7" });
      expect(accountAtProvider(account, "stripe")?.customerId).toBe("cus_7");
    });

    it("replaces the previous provider's account with the new provider's first subscription", async () => {
      const { store, state } = memoryStore(["org_1"]);
      state.accounts.set("org_1", localAccount);

      await processBillingEvent(purchase("evt_1"), "stripe", store);
      await processBillingEvent(changed("evt_2", { customerId: "cus_7" }), "stripe", store);

      const account = state.accounts.get("org_1");
      expect(account).toEqual({ ...subscription, provider: "stripe", customerId: "cus_7" });
      expect(accountAtProvider(account, "stripe")?.subscriptionId).toBe("sub_1");
    });
  });

  it("keeps the subscription and its customer whichever of checkout and subscription events comes first", async () => {
    // Another customer than the subscription's, so the order that ends on checkout shows which
    // one the account keeps.
    const checkoutCompleted: BillingEvent = {
      id: "evt_checkout",
      type: "checkout.completed",
      organizationId: "org_1",
      customerId: "cus_9",
    };
    for (const order of [
      [checkoutCompleted, changed("evt_sub")],
      [changed("evt_sub"), checkoutCompleted],
    ]) {
      const { store, state } = memoryStore(["org_1"]);
      for (const event of order) await processBillingEvent(event, "stripe", store);
      expect(state.accounts.get("org_1")).toEqual({ ...subscription, provider: "stripe" });
    }
  });

  it.each(["active", "canceled"])(
    "keeps a subscription's customer (%s) when a later purchase reports another one",
    async (status) => {
      const { store, state } = memoryStore(["org_1"]);
      await processBillingEvent(changed("evt_1", { status }), "stripe", store);
      // A payment started before subscribing (a bank debit) can complete afterwards, with the
      // customer its checkout created.
      await processBillingEvent(purchase("evt_2"), "stripe", store);
      expect(state.accounts.get("org_1")).toMatchObject({
        customerId: "cus_1",
        subscriptionId: "sub_1",
      });
      expect(state.purchases.size).toBe(1);
    },
  );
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

/** A seeded random generator (mulberry32): a failing sequence is replayed from its seed. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe("processBillingEvent over generated delivery sequences", () => {
  // Providers deliver each event at least once, in any order, and retry what failed. Whatever the
  // sequence, the end state must be the one where every event counted exactly once: purchases
  // recorded once, a refund kept whenever it came, one notification per failed payment, and the
  // organization's current subscription never replaced by an older one that was canceled.
  it("reaches the same end state for 300 sequences of duplicates, reorderings and retries", async () => {
    for (let seed = 1; seed <= 300; seed++) {
      const random = seeded(seed);
      const pick = (n: number) => Math.floor(random() * n);

      const events: BillingEvent[] = [];
      const purchases = new Map<string, { units: number; refunded?: "refund" | "chargeback" }>();
      for (let p = 0; p < 1 + pick(4); p++) {
        const purchaseId = `cs_${p}`;
        const units = 100 * (p + 1);
        // Stripe can report one paid session in two events (completed, async payment succeeded).
        for (let k = 0; k <= pick(2); k++) {
          events.push({
            id: `evt_paid_${p}_${k}`,
            type: "purchase.completed",
            purchaseId,
            organizationId: "org_1",
            customerId: "cus_1",
            product: "credits",
            units,
            paid: null,
          });
        }
        const reason = random() < 0.4 ? (random() < 0.5 ? "refund" : "chargeback") : undefined;
        purchases.set(purchaseId, { units, refunded: reason });
        if (reason) {
          for (let k = 0; k <= pick(2); k++) {
            events.push({
              id: `evt_refund_${p}_${k}`,
              type: "purchase.refunded",
              purchaseId,
              organizationId: "org_1",
              product: "credits",
              units,
              paid: null,
              reason,
            });
          }
        }
      }
      const failedPayments = pick(3);
      for (let k = 0; k < failedPayments; k++) {
        events.push({ id: `evt_failed_${k}`, type: "payment.failed", organizationId: "org_1" });
      }
      // The organization moved from an old subscription, now canceled, to a new one. Providers
      // re-read the current state, so every delivery about either says how it stands now.
      for (let k = 0; k <= pick(2); k++) {
        events.push(changed(`evt_old_${k}`, { subscriptionId: "sub_old", status: "canceled" }));
      }
      for (let k = 0; k <= pick(2); k++) {
        events.push(changed(`evt_new_${k}`, { subscriptionId: "sub_new", status: "active" }));
      }
      events.push(changed("evt_gone", { organizationId: "org_gone" }));

      // Every event once, in a random order, plus redeliveries anywhere in the queue.
      const queue = [...events];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = pick(i + 1);
        [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      }
      for (const event of events) {
        for (let k = 0; k < pick(3); k++) queue.splice(pick(queue.length + 1), 0, event);
      }

      const { store, state } = memoryStore(["org_1"], { failWrite: () => random() < 0.15 });
      let notifications = 0;
      for (let step = 0; queue.length > 0; step++) {
        if (step > 10_000) throw new Error(`seed ${seed}: retries never ended`);
        const event = queue.shift()!;
        try {
          const result = await processBillingEvent(event, "stripe", store);
          if (result.status === "processed" && result.notify) notifications += 1;
        } catch {
          queue.push(event); // The webhook answered 500; the provider sends it again later.
        }
      }

      const context = `seed ${seed}`;
      expect([...state.events.keys()].sort(), context).toEqual(
        [...new Set(events.map((event) => event.id))].sort(),
      );
      expect(notifications, context).toBe(failedPayments);
      expect(state.purchases.size, context).toBe(purchases.size);
      for (const [purchaseId, expected] of purchases) {
        const recorded = state.purchases.get(purchaseId);
        expect(recorded?.units, context).toBe(expected.units);
        expect(recorded?.refunded, context).toBe(expected.refunded);
      }
      expect(state.accounts.get("org_1"), context).toMatchObject({
        subscriptionId: "sub_new",
        status: "active",
      });
      expect(state.accounts.has("org_gone"), context).toBe(false);
    }
  });
});
