import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyBillingEvent } from "@/features/billing/apply-event";
import { WebhookSignatureError } from "@/lib/billing/types";

import { POST } from "../route";

// A refused webhook has to be visible to whoever runs the app: a wrong secret loses renewals and
// cancellations while checkout goes on working.

const mocks = vi.hoisted(() => ({ parseWebhook: vi.fn(), warn: vi.fn() }));

vi.mock("@/lib/billing/server", () => ({
  billingProvider: () => ({ id: "stripe", parseWebhook: mocks.parseWebhook }),
}));
vi.mock("@/features/billing/apply-event", () => ({ applyBillingEvent: vi.fn() }));
vi.mock("@/lib/logger", () => ({ createLogger: () => ({ warn: mocks.warn }) }));

const deliver = () =>
  POST(new Request("https://app.example.com/api/billing/webhook", { method: "POST", body: "{}" }));

describe("the billing webhook", () => {
  beforeEach(() => vi.clearAllMocks());

  it("logs why it refused an event, and doesn't tell the sender", async () => {
    mocks.parseWebhook.mockRejectedValue(new WebhookSignatureError("the secret doesn't match"));
    const response = await deliver();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid signature" });
    expect(applyBillingEvent).not.toHaveBeenCalled();
    expect(mocks.warn).toHaveBeenCalledWith("webhook refused", {
      provider: "stripe",
      reason: "the secret doesn't match",
    });
  });

  it("lets any other failure through, so the provider sends the event again", async () => {
    mocks.parseWebhook.mockRejectedValue(new Error("uses an unknown price"));
    await expect(deliver()).rejects.toThrow("uses an unknown price");
    expect(mocks.warn).not.toHaveBeenCalled();
  });
});
