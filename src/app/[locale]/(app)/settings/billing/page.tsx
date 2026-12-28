import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { ContactDialog } from "@/components/contact-dialog";
import { FormMessage } from "@/components/form-message";
import { PageSkeleton } from "@/components/page-skeleton";
import { SubmitButton } from "@/components/submit-button";
import { UsageBar } from "@/components/usage-bar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { openBillingPortal } from "@/features/billing/actions";
import { CheckoutPending } from "@/features/billing/components/checkout-pending";
import { PaymentMode } from "@/features/billing/components/payment-mode";
import { PricingPlans } from "@/features/billing/components/pricing-plans";
import { billingNotices, billingUsage } from "@/features/extensions";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import {
  accountAtProvider,
  canStartTrial,
  effectivePlan,
  formatLimit,
  paysPreviousProvider,
  trialDaysLeft,
} from "@/lib/billing/entitlements";
import { INTERVALS, type Interval, isSalesPlan } from "@/lib/billing/plans";
import {
  billingEnabled,
  billingProvider,
  countMembers,
  countSeats,
  getEntitlements,
} from "@/lib/billing/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing");
  return { title: t("metaTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function BillingPage(props: PageProps<"/[locale]/settings/billing">) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} />}>
      <Billing {...props} />
    </Suspense>
  );
}

async function Billing({ searchParams }: PageProps<"/[locale]/settings/billing">) {
  const { organization, member } = await requireOrg();
  const [
    { plan, account, grant },
    seats,
    members,
    { checkout, changed, interval: changedInterval, checkout_id: checkoutId },
  ] = await Promise.all([
    getEntitlements(organization.id),
    countSeats(organization.id),
    countMembers(organization.id),
    searchParams,
  ]);
  const canManage = hasPermission(member, { billing: ["manage"] });
  // BILLING_PROVIDER=none: the plans are shown, but nothing can be bought.
  const canBuy = billingEnabled();
  // Paid at the provider used before BILLING_PROVIDER changed: nothing is sold on top of it.
  const paysElsewhere = canBuy && paysPreviousProvider(account, billingProvider().id);
  const canChange = canManage && canBuy && !paysElsewhere;
  // The subscription's own plan: what a checkout or a plan change has changed, also while a higher
  // plan given by hand (`grant`) is the one in use.
  const paidPlan = effectivePlan(account);
  const paid = paidPlan.id !== "free";
  // A given plan is shown as such: the subscription, if any, isn't what applies.
  const subscribed = paid && !grant;
  const [t, tAll, format] = await Promise.all([
    getTranslations("billing"),
    getTranslations(),
    getFormatter(),
  ]);
  // Also under a grant: the subscription goes on, and its interval can still be switched.
  const currentInterval = paid && isInterval(account?.interval) ? account.interval : null;
  const planName = tAll(`plans.${plan.id}.name`);
  const paidPlanName = tAll(`plans.${paidPlan.id}.name`);
  const unlimited = tAll("common.unlimited");
  const formatDate = (date: Date) =>
    format.dateTime(date, { month: "long", day: "numeric", year: "numeric" });
  const trialEnd = paid && account?.status === "trialing" ? account.trialEnd : null;
  const description = grant
    ? [
        t("grantedUntil", { date: formatDate(grant.endsAt) }),
        // Only for those with the buttons below; others are told who can change the plan.
        canChange && t(isSalesPlan(plan.id) ? "grantedKeepSales" : "grantedKeep"),
        // Canceled, or on trial, underneath: without this line, only the provider's portal would
        // say so.
        paid && account?.cancelAt
          ? t("subscriptionEndsOn", { plan: paidPlanName, date: formatDate(account.cancelAt) })
          : trialEnd &&
            trialDaysLeft(trialEnd) > 0 &&
            t("subscriptionTrialEnds", { plan: paidPlanName, date: formatDate(trialEnd) }),
      ]
        .filter(Boolean)
        .join(" ")
    : subscribed && account?.cancelAt
      ? t("endsOn", { date: formatDate(account.cancelAt) })
      : trialEnd
        ? t("trialEnds", { date: formatDate(trialEnd), days: trialDaysLeft(trialEnd) })
        : subscribed && account?.currentPeriodEnd
          ? t("renewsOn", { date: formatDate(account.currentPeriodEnd) })
          : canBuy
            ? t("upgradeHint")
            : t("notSetUp");

  // The message after a purchase or a change. Under a grant the plan in use is another one, so it
  // speaks of the subscription.
  const changedTo = { plan: paidPlanName, interval: account?.interval ?? "none" };

  return (
    <div className="grid gap-6">
      {checkout === "success" &&
        (paid ? (
          <FormMessage tone="success">
            {grant ? t("subscriptionNow", changedTo) : t("thanks", { plan: paidPlanName })}
          </FormMessage>
        ) : (
          <CheckoutPending checkoutId={typeof checkoutId === "string" ? checkoutId : undefined} />
        ))}
      {/* The provider refused to open its checkout or portal (startCheckout reported why). */}
      {checkout === "failed" && <FormMessage tone="error">{t("checkoutFailed")}</FormMessage>}
      {/* After a plan or interval change made in the app (providers with `planChange`): the change
          read back from the provider (`startCheckout`) has stored it already; if that read failed,
          the webhook brings the new plan/interval. */}
      {typeof changed === "string" &&
        (changed === paidPlan.id &&
        (typeof changedInterval !== "string" || changedInterval === account?.interval) ? (
          <FormMessage tone="success">
            {t(grant ? "subscriptionNow" : "planChanged", changedTo)}
          </FormMessage>
        ) : (
          <CheckoutPending />
        ))}

      <Card role="region" aria-label={t("currentPlanLabel")}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {t("planTitle", { plan: planName })}
            <SubscriptionBadge status={subscribed ? account!.status : null} />
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {/* Room for what `billingUsage` adds (features/extensions.ts); one column on phones. */}
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12.5rem),1fr))] gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground">{t("members")}</dt>
              <dd className="grid gap-1.5 font-medium" data-testid="usage-members">
                <span>
                  {t("membersUsage", {
                    used: seats,
                    limit: formatLimit(plan.limits.members, unlimited),
                  })}
                </span>
                <UsageBar used={seats} limit={plan.limits.members} label={t("members")} />
              </dd>
            </div>
            {paid && paidPlan.pricing === "perMember" && (
              <div>
                <dt className="text-muted-foreground">{t("billedFor")}</dt>
                <dd className="font-medium" data-testid="billed-members">
                  {t("billedMembers", { count: account!.quantity })}
                </dd>
              </div>
            )}
            {billingUsage.map((Usage, index) => (
              <Usage key={index} />
            ))}
            <div>
              <dt className="text-muted-foreground">{t("projects")}</dt>
              <dd className="font-medium">
                {Number.isFinite(plan.limits.projects)
                  ? t("projectsLimit", { limit: plan.limits.projects })
                  : unlimited}
              </dd>
            </div>
          </dl>
          {account?.status === "past_due" && (
            <FormMessage tone="error">{t("paymentFailed")}</FormMessage>
          )}
          {canManage && accountAtProvider(account, billingProvider().id)?.customerId && (
            <form action={openBillingPortal}>
              <SubmitButton variant="outline">{t("manage")}</SubmitButton>
            </form>
          )}
          {canManage && paysElsewhere && (
            <>
              <FormMessage tone="info">{t("previousProvider")}</FormMessage>
              <ContactDialog
                subject={t("previousProviderSubject")}
                render={
                  <button
                    type="button"
                    className={buttonVariants({ variant: "outline", className: "w-fit" })}
                  />
                }
              >
                {t("change.askSupport")}
              </ContactDialog>
            </>
          )}
          {canBuy && !canManage && (
            <p className="text-sm text-muted-foreground">{t("billingManagersOnly")}</p>
          )}
          {!canBuy && canManage && (
            <p className="text-sm text-muted-foreground">{t("notSetUpAdmin")}</p>
          )}
        </CardContent>
      </Card>

      {billingNotices.map((Notice, index) => (
        <Notice key={index} />
      ))}

      {/* Only with something to pay for here: the plans, or what `billingUsage` sells. */}
      {(canChange || (canManage && canBuy && billingUsage.length > 0)) && <PaymentMode />}

      {/* Keyed by the subscription: Next.js keeps this page mounted between visits, and the
          cards' interval toggle must start over when the plan changes. */}
      <PricingPlans
        key={`${plan.id}-${paidPlan.id}-${currentInterval}`}
        mode="billing"
        // With a granted plan, the cards mark it as the one in use and still offer it, to keep it
        // once the grant ends: checkout starts from the subscription's plan.
        currentPlan={paidPlan.id}
        grantedPlan={grant ? plan.id : null}
        currentInterval={currentInterval}
        canManage={canChange}
        trialEligible={canStartTrial(account)}
        members={members}
      />
    </div>
  );
}

function isInterval(value: string | null | undefined): value is Interval {
  return (INTERVALS as readonly (string | null | undefined)[]).includes(value);
}

const STATUS_VARIANT = { active: "success", trialing: "info", past_due: "destructive" } as const;

async function SubscriptionBadge({ status }: { status: string | null }) {
  if (status !== "past_due" && status !== "trialing" && status !== "active") return null;
  const t = await getTranslations("billing.status");
  return <Badge variant={STATUS_VARIANT[status]}>{t(status)}</Badge>;
}
