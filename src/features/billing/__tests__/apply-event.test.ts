import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountChangedError } from "@/lib/billing/internal/process-event";
import type { BillingEvent, SubscriptionSnapshot } from "@/lib/billing/types";

import { applyBillingEvent } from "../apply-event";

// What applyBillingEvent() stores: the subscription as the provider has it now, and the newer of
// two on two customers, which the provider can't compare.

const mocks = vi.hoisted(() => ({
  account: null as null | Record<string, unknown>,
  readSubscription: vi.fn(),
  process: vi.fn(),
  recordEvent: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/features/billing/notifications", () => ({ notifyPaymentFailed: vi.fn() }));
vi.mock("@/lib/billing/extensions", () => ({ billingExtensions: [] }));
vi.mock("@/lib/billing/internal/store", () => ({ billingStore: {} }));
vi.mock("@/lib/billing/internal/process-event", async (original) => ({
  ...(await original<typeof import("@/lib/billing/internal/process-event")>()),
  processBillingEvent: mocks.process,
}));
vi.mock("@/lib/billing/server", () => ({
  billingProvider: () => ({ id: "stripe", readSubscription: mocks.readSubscription }),
  readBillingAccount: async () => mocks.account,
}));
vi.mock("@/lib/events/server", () => ({ recordEvent: mocks.recordEvent }));
vi.mock("@/lib/logger", () => ({
  createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }),
}));

const snapshot = (id: string, day: number, status = "active"): SubscriptionSnapshot => ({
  organizationId: "org_1",
  customerId: `cus_${id}`,
  subscriptionId: `sub_${id}`,
  createdAt: new Date(Date.UTC(2026, 0, day)),
  plan: "pro",
  interval: "monthly",
  status,
  currentPeriodEnd: null,
  cancelAt: null,
  quantity: 1,
  trialEnd: null,
});
const older = snapshot("old", 1);
const newer = snapshot("new", 2);

/**
 * The subscription stored after an event about `incoming`, with `stored` in the account. The
 * provider answers each with `atProvider`'s, or as given.
 */
async function storedAfter(
  incoming: SubscriptionSnapshot,
  stored: SubscriptionSnapshot,
  atProvider: SubscriptionSnapshot | Error = stored,
) {
  mocks.account = { ...stored, provider: "stripe" };
  mocks.readSubscription.mockImplementation(async (id: string) => {
    if (id === incoming.subscriptionId) return incoming;
    if (atProvider instanceof Error) throw atProvider;
    return atProvider;
  });
  const event: BillingEvent = { id: "evt_1", type: "subscription.changed", subscription: incoming };
  await applyBillingEvent(event, "stripe");
  return mocks.process.mock.lastCall?.[0].subscription.subscriptionId;
}

describe("applyBillingEvent with subscriptions on two customers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.process.mockResolvedValue({ status: "processed" });
  });

  it("keeps the newer subscription, whichever the event is about", async () => {
    expect(await storedAfter(older, newer)).toBe("sub_new");
    expect(await storedAfter(newer, older)).toBe("sub_new");
  });

  it("takes the older one when the stored one has ended at the provider", async () => {
    const ended = { ...newer, status: "canceled" };
    expect(await storedAfter(older, newer, ended)).toBe("sub_old");
  });

  it("stores the event's when the stored one can't be read", async () => {
    const unknown = new Error("No such subscription");
    expect(await storedAfter(older, newer, unknown)).toBe("sub_old");
  });

  it("compares nothing when the event is about the stored one", async () => {
    expect(await storedAfter({ ...newer, status: "past_due" }, newer)).toBe("sub_new");
    expect(mocks.readSubscription).toHaveBeenCalledTimes(1);
  });

  it("records no change when the event was ignored", async () => {
    mocks.process.mockResolvedValue({ status: "ignored", reason: "" });
    await storedAfter({ ...older, status: "canceled" }, newer);
    expect(mocks.recordEvent).not.toHaveBeenCalled();
  });
});

// Two webhooks at once: "active" is read, the cancellation after it is read and stored, and then
// the first one stores what it read.
describe("applyBillingEvent when the account changes while the provider is asked", () => {
  const active: BillingEvent = { id: "evt_1", type: "subscription.changed", subscription: newer };
  const accountAt = (time: number) => ({ ...newer, provider: "stripe", updatedAt: new Date(time) });

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.account = accountAt(1);
  });

  it("asks again and stores the current state", async () => {
    mocks.readSubscription.mockResolvedValueOnce(newer);
    mocks.process.mockImplementationOnce(async () => {
      mocks.account = accountAt(2);
      throw new AccountChangedError("org_1");
    });
    mocks.readSubscription.mockResolvedValueOnce({ ...newer, status: "canceled" });
    mocks.process.mockResolvedValueOnce({ status: "processed" });

    await applyBillingEvent(active, "stripe");
    const [event, , , readAgainst] = mocks.process.mock.lastCall!;
    expect(event).toMatchObject({ id: "evt_1", subscription: { status: "canceled" } });
    expect(readAgainst).toEqual(new Date(2));
    expect(mocks.recordEvent.mock.lastCall![0].data.status).toBe("canceled");
  });

  it("stores the provider's state, not the one the event came with", async () => {
    mocks.readSubscription.mockResolvedValue({ ...newer, status: "canceled" });
    mocks.process.mockResolvedValue({ status: "processed" });
    await applyBillingEvent(active, "stripe");
    expect(mocks.process.mock.lastCall![0].subscription.status).toBe("canceled");
  });

  it("gives up after a few reads, so the provider sends the event again", async () => {
    mocks.readSubscription.mockResolvedValue(newer);
    mocks.process.mockRejectedValue(new AccountChangedError("org_1"));
    await expect(applyBillingEvent(active, "stripe")).rejects.toThrow(AccountChangedError);
    expect(mocks.process).toHaveBeenCalledTimes(3);
  });

  it("doesn't retry any other failure", async () => {
    mocks.readSubscription.mockResolvedValue(newer);
    mocks.process.mockRejectedValue(new Error("database unavailable"));
    await expect(applyBillingEvent(active, "stripe")).rejects.toThrow("database unavailable");
    expect(mocks.process).toHaveBeenCalledTimes(1);
  });
});
