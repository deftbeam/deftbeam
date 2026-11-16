"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePermission } from "@/lib/auth/organization";
import { hasAccess, trialDaysFor } from "@/lib/billing/entitlements";
import { billableQuantity, INTERVALS, PAID_PLAN_IDS, PLANS } from "@/lib/billing/plans";
import {
  billingEnabled,
  billingProvider,
  countMembers,
  getBillingAccount,
} from "@/lib/billing/server";
import { env } from "@/lib/env";
import { recordEvent } from "@/lib/events/server";

const BILLING_PAGE = `${env.NEXT_PUBLIC_APP_URL}/settings/billing`;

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
  // confirmation page) and made only when that page sends it back confirmed.
  const provider = billingProvider();
  if (account?.subscriptionId && hasAccess(account.status) && provider.planChange) {
    if (formData.get("confirmed") !== "yes") {
      redirect(`${BILLING_PAGE}/change?${new URLSearchParams({ plan, interval })}`);
    }
    await provider.planChange.apply({
      subscriptionId: account.subscriptionId,
      plan,
      interval,
      quantity,
    });
    redirect(`${BILLING_PAGE}?changed=${plan}`);
  }
  if (account?.customerId && hasAccess(account.status)) {
    const { url } = await provider.createPortal({
      organizationId: organization.id,
      customerId: account.customerId,
      returnUrl: BILLING_PAGE,
    });
    redirect(url);
  }

  const { url } = await provider.createCheckout({
    organizationId: organization.id,
    email: user.email,
    customerId: account?.customerId ?? null,
    plan,
    interval,
    quantity,
    trialDays: trialDaysFor(PLANS[plan], account),
    locale: await getLocale(),
    successUrl: `${BILLING_PAGE}?checkout=success`,
    cancelUrl: BILLING_PAGE,
  });
  redirect(url);
}

/** Opens the provider's customer portal: change plan, cancel, payment methods, invoices. */
export async function openBillingPortal() {
  const { organization } = await requirePermission({ billing: ["manage"] });
  const account = await getBillingAccount(organization.id);
  if (!billingEnabled() || !account?.customerId) redirect("/settings/billing");

  const { url } = await billingProvider().createPortal({
    organizationId: organization.id,
    customerId: account.customerId,
    returnUrl: BILLING_PAGE,
  });
  redirect(url);
}
