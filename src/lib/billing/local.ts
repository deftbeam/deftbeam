import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { INTERVALS, PAID_PLAN_IDS, SUBSCRIPTION_PLAN_IDS } from "./plans";
import { WebhookSignatureError, type BillingEvent, type BillingProvider } from "./types";

// A stand-in for Stripe so billing works locally with no account: "checkout" and the
// "customer portal" are pages inside this app (src/app/billing/local), and they deliver signed
// webhook events to the same /api/billing/webhook route Stripe uses. The env check in
// src/lib/env/schema.ts refuses this provider unless the app runs on localhost.

const SIGNATURE_HEADER = "x-local-billing-signature";
const TOKEN_TTL_MS = 60 * 60 * 1000;

function keyFrom(secret: string) {
  // Derived from the auth secret so local billing needs no extra configuration.
  return createHash("sha256").update(`deftbeam-local-billing:${secret}`).digest();
}

function sign(key: Buffer, data: string) {
  return createHmac("sha256", key).update(data).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const checkoutToken = z.object({
  kind: z.literal("checkout"),
  organizationId: z.string(),
  customerId: z.string().nullable(),
  plan: z.enum(PAID_PLAN_IDS),
  interval: z.enum(INTERVALS),
  quantity: z.number().int().min(1),
  trialDays: z.number().int().min(0),
  successUrl: z.string(),
  cancelUrl: z.string(),
  exp: z.number(),
});

const portalToken = z.object({
  kind: z.literal("portal"),
  organizationId: z.string(),
  customerId: z.string(),
  returnUrl: z.string(),
  exp: z.number(),
});

const purchaseToken = z.object({
  kind: z.literal("purchase"),
  organizationId: z.string(),
  customerId: z.string().nullable(),
  product: z.object({
    id: z.string(),
    units: z.number().int().min(1),
    priceCents: z.number().int().min(0),
  }),
  successUrl: z.string(),
  cancelUrl: z.string(),
  exp: z.number(),
});

export type LocalCheckoutToken = z.infer<typeof checkoutToken>;
export type LocalPurchaseToken = z.infer<typeof purchaseToken>;
export type LocalPortalToken = z.infer<typeof portalToken>;

const snapshot = z.object({
  organizationId: z.string(),
  customerId: z.string(),
  subscriptionId: z.string(),
  plan: z.enum(SUBSCRIPTION_PLAN_IDS),
  interval: z.enum(INTERVALS),
  status: z.string(),
  currentPeriodEnd: z.coerce.date().nullable(),
  cancelAt: z.coerce.date().nullable(),
  quantity: z.number().int().min(1),
  trialEnd: z.coerce.date().nullable(),
});

const paid = z.object({ amountCents: z.number().int().min(0), currency: z.string() }).nullable();

const eventSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string(), type: z.literal("subscription.changed"), subscription: snapshot }),
  z.object({
    id: z.string(),
    type: z.literal("checkout.completed"),
    organizationId: z.string(),
    customerId: z.string(),
  }),
  z.object({ id: z.string(), type: z.literal("payment.failed"), organizationId: z.string() }),
  z.object({
    id: z.string(),
    type: z.literal("purchase.completed"),
    purchaseId: z.string(),
    organizationId: z.string(),
    customerId: z.string().nullable(),
    product: z.string(),
    units: z.number().int().min(1),
    paid,
  }),
  z.object({
    id: z.string(),
    type: z.literal("purchase.refunded"),
    purchaseId: z.string(),
    organizationId: z.string(),
    product: z.string(),
    units: z.number().int().min(1),
    paid,
    reason: z.enum(["refund", "chargeback"]),
  }),
]);

export function localId(prefix: "cus" | "sub" | "evt" | "pay") {
  return `local_${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
}

export function createLocalBilling({ secret, appUrl }: { secret: string; appUrl: string }) {
  const key = keyFrom(secret);

  function encode(payload: object) {
    const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${data}.${sign(key, data)}`;
  }

  function decode<T>(token: string, schema: z.ZodType<T>): T | null {
    const [data, signature] = token.split(".");
    if (!data || !signature || !safeEqual(sign(key, data), signature)) return null;
    const parsed = schema.safeParse(JSON.parse(Buffer.from(data, "base64url").toString()));
    if (!parsed.success) return null;
    return (parsed.data as { exp: number }).exp > Date.now() ? parsed.data : null;
  }

  /** Sends an event to the app's webhook route, exactly as a real provider would. */
  async function deliver(event: BillingEvent) {
    const body = JSON.stringify(event);
    const response = await fetch(`${appUrl}/api/billing/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", [SIGNATURE_HEADER]: sign(key, body) },
      body,
    });
    if (!response.ok) throw new Error(`Local webhook delivery failed: HTTP ${response.status}`);
  }

  const provider: BillingProvider = {
    id: "local",
    testMode: true,

    async createCheckout(input) {
      const token = encode({ kind: "checkout", ...input, exp: Date.now() + TOKEN_TTL_MS });
      return { url: `${appUrl}/billing/local/checkout?token=${token}` };
    },

    async createPurchaseCheckout({ organizationId, customerId, product, successUrl, cancelUrl }) {
      const token = encode({
        kind: "purchase",
        organizationId,
        customerId,
        product: { id: product.id, units: product.units, priceCents: product.priceCents },
        successUrl,
        cancelUrl,
        exp: Date.now() + TOKEN_TTL_MS,
      });
      return { url: `${appUrl}/billing/local/checkout?token=${token}` };
    },

    // The test provider has no invoices; the caller still records the charge, which is what the
    // app shows. Doing nothing twice is safe, so a failed call may be retried.
    idempotentCharges: true,
    async chargeOnNextInvoice() {},

    async createPortal({ organizationId, customerId, returnUrl }) {
      const token = encode({
        kind: "portal",
        organizationId,
        customerId,
        returnUrl,
        exp: Date.now() + TOKEN_TTL_MS,
      });
      return { url: `${appUrl}/billing/local/portal?token=${token}` };
    },

    async updateQuantity({ subscription, quantity }) {
      await deliver({
        id: localId("evt"),
        type: "subscription.changed",
        subscription: { ...subscription, quantity },
      });
    },

    async parseWebhook(rawBody, headers): Promise<BillingEvent> {
      const signature = headers.get(SIGNATURE_HEADER) ?? "";
      if (!safeEqual(sign(key, rawBody), signature)) throw new WebhookSignatureError();
      return eventSchema.parse(JSON.parse(rawBody));
    },
  };

  return {
    provider,
    readCheckoutToken: (token: string) => decode(token, checkoutToken),
    readPurchaseToken: (token: string) => decode(token, purchaseToken),
    readPortalToken: (token: string) => decode(token, portalToken),
    deliver,
  };
}

export type LocalBilling = ReturnType<typeof createLocalBilling>;
