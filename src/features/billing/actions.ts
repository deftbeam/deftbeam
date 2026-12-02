"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { z } from "zod";

import { applyBillingEvent } from "@/features/billing/apply-event";
import { requireOrg, requirePermission } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { hasAccess, trialDaysFor } from "@/lib/billing/entitlements";
import { decideChange } from "@/lib/billing/plan-change-policy";
import { billableQuantity, INTERVALS, PAID_PLAN_IDS, PLANS } from "@/lib/billing/plans";
import {
  billingEnabled,
  billingProvider,
  countMembers,
  getBillingAccount,
} from "@/lib/billing/server";
import { snapshotFromAccount } from "@/lib/billing/snapshot";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";

const BILLING_PAGE = `${env.NEXT_PUBLIC_APP_URL}/settings/billing`;
const log = createLogger("billing");

const checkoutSchema = z.object({
  plan: z.enum(PAID_PLAN_IDS),
  interval: z.enum(INTERVALS),
});

/** Sends someone who manages billing to the provider's checkout for a paid plan. */
export async function startCheckout(formData: FormData) {
  const { user, organization } = await requirePermission({ billing: ["manage"] });
  // The billing page explains why there's nothing to buy (BILLING_PROVIDER=none).
  if (!billingEnabled()) redirect(BILLING_PAGE);
  const { plan, interval } = checkoutSchema.parse(Object.fromEntries(formData));
  await recordEvent({
    type: "billing.checkoutStarted",
    organizationId: organization.id,
    actorId: user.id,
    data: { plan, interval },
  });
  const [account, members] = await Promise.all([
    getBillingAccount(organization.id),
    countMembers(organization.id),
  ]);
  const quantity = billableQuantity(PLANS[plan], members);

  // Never open a second subscription. Plans change in place where the provider supports it, and
  // in its customer portal otherwise. In place, the change is shown with its price first (the
  // confirmation page) and made only when that page sends it back confirmed, and only when the
  // change policy says it's made now (docs/billing.md, "Changing plans").
  const provider = billingProvider();
  if (account?.subscriptionId && hasAccess(account.status) && provider.planChange) {
    const changePage = `${BILLING_PAGE}/change?${new URLSearchParams({ plan, interval })}`;
    if (formData.get("confirmed") !== "yes") redirect(changePage);
    const current = snapshotFromAccount(account);
    const decision = current ? decideChange(current, { plan, interval }) : null;
    // Refused (a payment due) or at the renewal (support makes it): the page says which.
    if (!decision || !("when" in decision) || decision.when !== "now") redirect(changePage);
    try {
      await provider.planChange.apply({
        subscriptionId: account.subscriptionId,
        plan,
        interval,
        quantity,
        billing: decision.billing,
      });
    } catch (error) {
      // Usually a declined card on a change charged now: the provider changed nothing. The page
      // says so; the error is still logged for anything else.
      log.warn("plan change failed", { organizationId: organization.id, plan, interval, error });
      redirect(`${changePage}&failed=1`);
    }
    redirect(`${BILLING_PAGE}?changed=${plan}&interval=${interval}`);
  }
  if (account?.customerId && hasAccess(account.status)) {
    await goToProvider("portal", organization.id, () =>
      provider.createPortal({
        organizationId: organization.id,
        customerId: account.customerId!,
        returnUrl: BILLING_PAGE,
      }),
    );
  }

  const locale = await getLocale();
  await goToProvider("checkout", organization.id, () =>
    provider.createCheckout({
      organizationId: organization.id,
      email: user.email,
      customerId: account?.customerId ?? null,
      plan,
      interval,
      quantity,
      trialDays: trialDaysFor(PLANS[plan], account),
      locale,
      successUrl: `${BILLING_PAGE}?checkout=success`,
      cancelUrl: BILLING_PAGE,
    }),
  );
}

/**
 * Sends the person to the provider's checkout or portal. When the provider refuses to open it (a
 * price archived in its dashboard, a key without access to it), they're sent back to Billing with
 * a message that nothing was charged, and the error is reported for whoever runs the app, instead
 * of an error page.
 */
async function goToProvider(
  page: "checkout" | "portal",
  organizationId: string,
  open: () => Promise<{ url: string }>,
): Promise<never> {
  let url: string;
  try {
    ({ url } = await open());
  } catch (error) {
    log.error(`the payment provider didn't open its ${page}`, { organizationId, error });
    await reportError(
      error,
      { source: "request", request: { method: "POST", path: "/settings/billing" } },
      env,
    );
    redirect(`${BILLING_PAGE}?checkout=failed`);
  }
  redirect(url);
}

/** Opens the provider's customer portal: change plan, cancel, payment methods, invoices. */
export async function openBillingPortal() {
  const { organization } = await requirePermission({ billing: ["manage"] });
  const account = await getBillingAccount(organization.id);
  if (!billingEnabled() || !account?.customerId) redirect("/settings/billing");

  const customerId = account.customerId;
  await goToProvider("portal", organization.id, () =>
    billingProvider().createPortal({
      organizationId: organization.id,
      customerId,
      returnUrl: BILLING_PAGE,
    }),
  );
}

/**
 * Back from checkout: reads the subscription the checkout made from the provider and processes
 * it exactly as the webhook would, so the plan shows at once instead of when the webhook
 * arrives (and locally, without forwarding webhooks). The provider is the source: the ID only
 * says which checkout to read, and one made for another organization changes nothing here.
 * Returns whether the plan was updated.
 */
export async function confirmCheckout(checkoutId: string): Promise<boolean> {
  const { organization, member } = await requireOrg();
  if (!hasPermission(member, { billing: ["manage"] })) return false;
  const provider = billingProvider();
  if (!provider.readCheckout || !/^[\w-]{1,255}$/.test(checkoutId)) return false;
  let subscription;
  try {
    subscription = await provider.readCheckout(checkoutId);
  } catch {
    // Unknown or someone else's ID at the provider: the page keeps waiting for the webhook.
    return false;
  }
  if (!subscription || subscription.organizationId !== organization.id) return false;
  await applyBillingEvent(
    { id: `checkout_${checkoutId}`, type: "subscription.changed", subscription },
    provider.id,
  );
  return true;
}
