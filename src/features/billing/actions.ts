"use server";

import { getLocale } from "next-intl/server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { applyBillingEvent } from "@/features/billing/apply-event";
import { currentSubscription } from "@/features/billing/current-subscription";
import { goToProvider } from "@/features/billing/go-to-provider";
import { requireOrg, requirePermission } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { isStaleTab, SHOWN_ORGANIZATION_FIELD } from "@/lib/auth/shown-organization";
import {
  accountAtProvider,
  hasAccess,
  paysPreviousProvider,
  trialDaysFor,
} from "@/lib/billing/entitlements";
import { decideChange } from "@/lib/billing/internal/plan-change-policy";
import { billableQuantity, INTERVALS, PAID_PLAN_IDS, PLANS } from "@/lib/billing/plans";
import {
  billingEnabled,
  billingProvider,
  countMembers,
  getBillingAccount,
  getEntitlements,
  readBillingAccount,
} from "@/lib/billing/server";
import { env } from "@/lib/env";
import { recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";

const BILLING_PAGE = `${env.NEXT_PUBLIC_APP_URL}/settings/billing`;
// Where a portal that didn't open comes back to, told apart from a checkout: nothing was being paid.
const PORTAL_FAILED_PAGE = `${BILLING_PAGE}?opening=portal`;
// Asked for in a tab still showing another organization (isStaleTab()): nothing was opened, and the
// page says which organization is the active one.
const SWITCHED_PAGE = `${BILLING_PAGE}?switched=1`;
const log = createLogger("billing");

const checkoutSchema = z.object({
  plan: z.enum(PAID_PLAN_IDS),
  interval: z.enum(INTERVALS),
});

/** Sends someone who manages billing to the provider's checkout for a paid plan. */
export async function startCheckout(formData: FormData) {
  const { user, organization } = await requireOrg();
  // Before the permission: whoever may not pay in the organization switched to is told the same.
  if (isStaleTab(organization, formData.get(SHOWN_ORGANIZATION_FIELD))) {
    // The redirect alone keeps the layout, whose header and forms would go on naming the other
    // organization, so every next try would be refused too.
    refresh();
    redirect(SWITCHED_PAGE);
  }
  await requirePermission({ billing: ["manage"] });
  // The billing page explains why there's nothing to buy (BILLING_PROVIDER=none).
  if (!billingEnabled()) redirect(BILLING_PAGE);
  const { plan, interval } = checkoutSchema.parse(Object.fromEntries(formData));
  await recordEvent({
    type: "billing.checkoutStarted",
    organizationId: organization.id,
    actorId: user.id,
    data: { plan, interval },
  });
  const [{ account, grant }, members] = await Promise.all([
    getEntitlements(organization.id),
    countMembers(organization.id),
  ]);
  const quantity = billableQuantity(PLANS[plan], members);

  // Never open a second subscription. Plans change in place where the provider supports it, and
  // in its customer portal otherwise. In place, the change is shown with its price first (the
  // confirmation page) and made only when that page sends it back confirmed, billed the way it
  // was shown, and only when the change policy says it's made now (docs/billing.md, "Changing
  // plans").
  const provider = billingProvider();
  // BILLING_PROVIDER was switched. Still paid there: the billing page says to contact support.
  if (paysPreviousProvider(account, provider.id)) redirect(BILLING_PAGE);
  // Otherwise another provider's account starts a new checkout here; the full account still
  // decides the trial below.
  const own = accountAtProvider(account, provider.id);
  if (own?.subscriptionId && hasAccess(own.status) && provider.planChange) {
    const changePage = `${BILLING_PAGE}/change?${new URLSearchParams({ plan, interval })}`;
    const confirmed = formData.get("confirmed");
    if (!confirmed) redirect(changePage);
    const current = await currentSubscription(own).catch((error: unknown) => {
      log.warn("plan change not made, reading the subscription failed", {
        organizationId: organization.id,
        error,
      });
      return null;
    });
    const decision = current ? decideChange(current, { plan, interval }, { grant }) : null;
    // Refused (a payment due, or canceled) or at the renewal (support makes it): the page says which. Billed
    // another way than they confirmed (the trial ended meanwhile): it shows the new price first.
    if (
      !current ||
      !decision ||
      !("when" in decision) ||
      decision.when !== "now" ||
      decision.billing !== confirmed
    ) {
      redirect(changePage);
    }
    let unpaid: Awaited<ReturnType<typeof provider.planChange.apply>>;
    try {
      unpaid = await provider.planChange.apply({
        subscriptionId: current.subscriptionId,
        plan,
        interval,
        quantity,
        billing: decision.billing,
      });
    } catch (error) {
      // The provider refused the change (a declined card, where it has no page to pay on) and
      // changed nothing. The page says so; the error is still logged for anything else.
      log.warn("plan change failed", { organizationId: organization.id, plan, interval, error });
      redirect(`${changePage}&failed=1`);
    }
    // Nothing has changed yet: the webhook stores the new plan once the person has paid there.
    if (unpaid) redirect(unpaid.paymentUrl);
    await storeChangedSubscription(current.subscriptionId, organization.id);
    redirect(`${BILLING_PAGE}?changed=${plan}&interval=${interval}`);
  }
  if (own?.customerId && hasAccess(own.status)) {
    const customerId = own.customerId;
    await goToProvider(
      { page: "portal", organizationId: organization.id, back: PORTAL_FAILED_PAGE },
      () =>
        provider.createPortal({
          organizationId: organization.id,
          customerId,
          returnUrl: BILLING_PAGE,
        }),
    );
  }

  const locale = await getLocale();
  await goToProvider(
    { page: "checkout", organizationId: organization.id, back: BILLING_PAGE },
    async () =>
      provider.createCheckout({
        organizationId: organization.id,
        email: user.email,
        customerId: await customerForCheckout(account, organization, user.email),
        plan,
        interval,
        quantity,
        trialDays: trialDaysFor(PLANS[plan], account, grant),
        locale,
        successUrl: `${BILLING_PAGE}?checkout=success`,
        cancelUrl: BILLING_PAGE,
      }),
  );
}

/**
 * The organization's customer at the provider, made and stored before its first checkout where the
 * provider supports it (`createCustomer`). Of two first checkouts started at once, both use the
 * customer stored first; the other is left empty at the provider.
 */
async function customerForCheckout(
  account: Awaited<ReturnType<typeof getBillingAccount>>,
  organization: { id: string; name: string },
  email: string,
): Promise<string | null> {
  const provider = billingProvider();
  const own = accountAtProvider(account, provider.id);
  if (own?.customerId) return own.customerId;
  // Another provider's subscription keeps the account until this checkout is paid.
  if (!provider.createCustomer || account?.subscriptionId) return null;
  const customerId = await provider.createCustomer({
    organizationId: organization.id,
    name: organization.name,
    email,
  });
  await applyBillingEvent(
    {
      id: `customer_${customerId}`,
      type: "checkout.completed",
      organizationId: organization.id,
      customerId,
    },
    provider.id,
  );
  const stored = await readBillingAccount(organization.id);
  return accountAtProvider(stored, provider.id)?.customerId ?? customerId;
}

/**
 * After a plan change made in the app: reads the subscription back from the provider and
 * processes it exactly as the webhook would, as the return from checkout does
 * (`confirmCheckout`). Without it the billing page waits for the webhook, and a late or lost one
 * leaves it saying the old plan after the provider has already changed (and billed) it; locally,
 * every change would need `stripe listen`. The webhook that follows reads the same state, so the
 * two agree whichever comes first. A failed read changes nothing: the page waits for the webhook.
 */
async function storeChangedSubscription(subscriptionId: string, organizationId: string) {
  const provider = billingProvider();
  if (!provider.readSubscription) return;
  try {
    const subscription = await provider.readSubscription(subscriptionId);
    // The subscription came from this organization's own account; a mismatch is never written.
    if (subscription.organizationId !== organizationId) return;
    await applyBillingEvent(
      // Unique per change: a second change of the same subscription is a new event, not a duplicate.
      { id: `change_${subscriptionId}_${Date.now()}`, type: "subscription.changed", subscription },
      provider.id,
    );
  } catch (error) {
    log.warn("plan change made, reading it back failed", { organizationId, error });
  }
}

/**
 * Opens the provider's customer portal: change plan, cancel, payment methods, invoices. `shownId` is
 * the organization the page with the link shows, or null when the address was opened by itself.
 */
export async function openBillingPortal(shownId: string | null) {
  const { organization } = await requireOrg();
  if (shownId !== null && isStaleTab(organization, shownId)) redirect(SWITCHED_PAGE);
  await requirePermission({ billing: ["manage"] });
  const provider = billingProvider();
  const own = accountAtProvider(await getBillingAccount(organization.id), provider.id);
  if (!billingEnabled() || !own?.customerId) redirect("/settings/billing");

  const customerId = own.customerId;
  await goToProvider(
    { page: "portal", organizationId: organization.id, back: PORTAL_FAILED_PAGE },
    () =>
      provider.createPortal({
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
  try {
    const subscription = await provider.readCheckout(checkoutId);
    if (!subscription || subscription.organizationId !== organization.id) return false;
    await applyBillingEvent(
      { id: `checkout_${checkoutId}`, type: "subscription.changed", subscription },
      provider.id,
    );
    return true;
  } catch (error) {
    // An unknown ID, or the provider can't be reached: the page keeps waiting for the webhook.
    log.warn("reading the checkout back failed, waiting for the webhook", {
      organizationId: organization.id,
      checkoutId,
      error,
    });
    return false;
  }
}
