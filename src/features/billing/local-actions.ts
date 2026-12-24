"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/session";
import { billingExtensions } from "@/lib/billing/extensions";
import { snapshotFromAccount } from "@/lib/billing/internal/snapshot";
import { localId } from "@/lib/billing/local";
import { CURRENCY, INTERVALS, SUBSCRIPTION_PLAN_IDS, type Interval } from "@/lib/billing/plans";
import { getBillingAccount, localBillingTools } from "@/lib/billing/server";
import type { SubscriptionSnapshot } from "@/lib/billing/types";

// Server actions behind the local provider's pretend checkout and customer portal
// (src/app/billing/local). Each one delivers webhook events the way Stripe would.

function tools() {
  const local = localBillingTools();
  if (!local) notFound();
  return local;
}

const DAY = 86_400_000;

function periodEnd(interval: Interval, from = new Date()) {
  const end = new Date(from);
  if (interval === "monthly") end.setMonth(end.getMonth() + 1);
  else end.setFullYear(end.getFullYear() + 1);
  return end;
}

export async function payLocalCheckout(formData: FormData) {
  await requireUser();
  const local = tools();
  const checkout = local.readCheckoutToken(String(formData.get("token")));
  if (!checkout) redirect("/settings/billing");

  const customerId = checkout.customerId ?? localId("cus");
  // Like a real provider: a trial starts now and the first payment is due when it ends.
  const trialEnd = checkout.trialDays > 0 ? new Date(Date.now() + checkout.trialDays * DAY) : null;
  await local.deliver({
    id: localId("evt"),
    type: "checkout.completed",
    organizationId: checkout.organizationId,
    customerId,
  });
  await local.deliver({
    id: localId("evt"),
    type: "subscription.changed",
    subscription: {
      organizationId: checkout.organizationId,
      customerId,
      subscriptionId: localId("sub"),
      plan: checkout.plan,
      interval: checkout.interval,
      status: trialEnd ? "trialing" : "active",
      currentPeriodEnd: trialEnd ?? periodEnd(checkout.interval),
      cancelAt: null,
      quantity: checkout.quantity,
      trialEnd,
    },
  });
  redirect(checkout.successUrl);
}

/** Pays a one-time purchase: the webhook records it, as a real provider's would. */
export async function payLocalPurchase(formData: FormData) {
  await requireUser();
  const local = tools();
  const purchase = local.readPurchaseToken(String(formData.get("token")));
  if (!purchase) redirect("/settings/billing");

  await local.deliver({
    id: localId("evt"),
    type: "purchase.completed",
    purchaseId: localId("pay"),
    organizationId: purchase.organizationId,
    customerId: purchase.customerId ?? localId("cus"),
    product: purchase.product.id,
    units: purchase.product.units,
    paid: { amountCents: purchase.product.priceCents, currency: CURRENCY },
  });
  redirect(purchase.successUrl);
}

const portalAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("change-plan"),
    plan: z.enum(SUBSCRIPTION_PLAN_IDS),
    interval: z.enum(INTERVALS),
  }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("fail-payment") }),
  z.object({ action: z.literal("recover-payment") }),
  z.object({ action: z.literal("end-now") }),
  z.object({ action: z.literal("trial-ending-soon") }),
  z.object({ action: z.literal("end-trial") }),
]);

export async function localPortalAction(formData: FormData) {
  await requireUser();
  const local = tools();
  const token = String(formData.get("token"));
  const portal = local.readPortalToken(token);
  if (!portal) redirect("/settings/billing");

  const account = await getBillingAccount(portal.organizationId);
  const current = account ? snapshotFromAccount(account) : null;
  if (!current) redirect(portal.returnUrl);
  const change = portalAction.parse(Object.fromEntries(formData));
  const send = (subscription: SubscriptionSnapshot) =>
    local.deliver({ id: localId("evt"), type: "subscription.changed", subscription });

  switch (change.action) {
    case "change-plan":
      await send({ ...current, plan: change.plan, interval: change.interval, status: "active" });
      break;
    case "cancel":
      // A canceled trial ends with the trial; a paid plan at the end of the period.
      await send({ ...current, cancelAt: current.currentPeriodEnd });
      break;
    case "trial-ending-soon": {
      // Moves the trial's end two days ahead, then lets billing modules react right away
      // instead of on tomorrow's daily run.
      const soon = new Date(Date.now() + 2 * DAY);
      await send({
        ...current,
        trialEnd: soon,
        currentPeriodEnd: soon,
        cancelAt: current.cancelAt && soon,
      });
      for (const extension of billingExtensions) await extension.trialEndingSoon?.();
      break;
    }
    case "end-trial":
      // The trial is over: the first payment goes through, unless the trial was canceled.
      await send(
        current.cancelAt
          ? { ...current, status: "canceled", trialEnd: new Date() }
          : {
              ...current,
              status: "active",
              trialEnd: new Date(),
              currentPeriodEnd: periodEnd(current.interval),
            },
      );
      break;
    case "resume":
      await send({ ...current, cancelAt: null });
      break;
    case "fail-payment":
      await send({ ...current, status: "past_due" });
      await local.deliver({
        id: localId("evt"),
        type: "payment.failed",
        organizationId: portal.organizationId,
      });
      break;
    case "recover-payment":
      await send({ ...current, status: "active" });
      break;
    case "end-now":
      await send({ ...current, status: "canceled", cancelAt: new Date() });
      break;
  }
  redirect(`/billing/local/portal?token=${token}`);
}
