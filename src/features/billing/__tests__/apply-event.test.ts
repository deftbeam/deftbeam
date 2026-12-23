import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BillingEvent, SubscriptionSnapshot } from "@/lib/billing/types";

import { applyBillingEvent } from "../apply-event";

// Two subscriptions on two customers: the provider can't compare those, so applyBillingEvent()
// does before it stores one.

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
vi.mock("@/lib/billing/internal/process-event", () => ({ processBillingEvent: mocks.process }));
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

/** The subscription stored after an event about `incoming`, with `stored` in the account. */
async function storedAfter(incoming: SubscriptionSnapshot, stored: SubscriptionSnapshot) {
  mocks.account = { ...stored, provider: "stripe" };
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
    mocks.readSubscription.mockResolvedValueOnce(newer);
    expect(await storedAfter(older, newer)).toBe("sub_new");
    mocks.readSubscription.mockResolvedValueOnce(older);
    expect(await storedAfter(newer, older)).toBe("sub_new");
  });

  it("takes the older one when the stored one has ended at the provider", async () => {
    mocks.readSubscription.mockResolvedValueOnce({ ...newer, status: "canceled" });
    expect(await storedAfter(older, newer)).toBe("sub_old");
  });

  it("stores the event's when the stored one can't be read", async () => {
    mocks.readSubscription.mockRejectedValueOnce(new Error("No such subscription"));
    expect(await storedAfter(older, newer)).toBe("sub_old");
  });

  it("asks the provider nothing about the same subscription", async () => {
    expect(await storedAfter({ ...newer, status: "past_due" }, newer)).toBe("sub_new");
    expect(mocks.readSubscription).not.toHaveBeenCalled();
  });

  it("records no change when the event was ignored", async () => {
    mocks.process.mockResolvedValue({ status: "ignored", reason: "" });
    await storedAfter({ ...older, status: "canceled" }, newer);
    expect(mocks.recordEvent).not.toHaveBeenCalled();
  });
});
