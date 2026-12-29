import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { ContactDialog } from "@/components/contact-dialog";
import { FormMessage } from "@/components/form-message";
import { PageSkeleton } from "@/components/page-skeleton";
import { UsageBar } from "@/components/usage-bar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckoutPending } from "@/features/billing/components/checkout-pending";
import { PaymentMode } from "@/features/billing/components/payment-mode";
import { PortalLink } from "@/features/billing/components/portal-link";
import { PricingPlans } from "@/features/billing/components/pricing-plans";
import { billingNotices, billingUsage } from "@/features/extensions";
import { countProjects } from "@/features/projects/queries";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import {
  accountAtProvider,
  effectivePlan,
  formatLimit,
  paysPreviousProvider,
  trialDaysFor,
  trialDaysLeft,
} from "@/lib/billing/entitlements";
import { INTERVALS, type Interval, isSalesPlan, type PlanId, PLANS } from "@/lib/billing/plans";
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
    projects,
    { checkout, opening, switched, changed, interval: changedInterval, checkout_id: checkoutId },
  ] = await Promise.all([
    getEntitlements(organization.id),
    countSeats(organization.id),
    countMembers(organization.id),
    countProjects(organization.id),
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
  const formatDate = (date: Date) =>
    format.dateTime(date, { month: "long", day: "numeric", year: "numeric" });
  const trialEnd = paid && account?.status === "trialing" ? account.trialEnd : null;
  // A subscriber changes plans, which starts no free days.
  const freeDays = Object.fromEntries(
    Object.values(PLANS).map((offered) => [
      offered.id,
      paid ? 0 : trialDaysFor(offered, account, grant),
    ]),
  ) as Record<PlanId, number>;

  // Subscribing now keeps every day left of the plan given, unless there are more than a checkout
  // can start with.
  const allDaysFree = grant !== null && freeDays[plan.id] >= trialDaysLeft(grant.endsAt);
  const description = grant
    ? [
        t("grantedUntil", { date: formatDate(grant.endsAt) }),
        // Only for those with the buttons below; others are told who can change the plan.
        canChange &&
          (isSalesPlan(plan.id)
            ? t("grantedKeepSales")
            : // Paid underneath, keeping it is a plan change, charged as the next page says.
              t(allDaysFree ? "grantedKeepFree" : "grantedKeep")),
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

  // Someone who can buy, with a bigger plan on the cards below.
  const canUpgrade = canChange && Object.values(PLANS).some(({ rank }) => rank > plan.rank);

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
      {/* Sent from a tab still showing another organization (SWITCHED_PAGE in the actions). */}
      {switched && (
        <FormMessage tone="warning">
          {t("switchedElsewhere", { organization: organization.name })}
        </FormMessage>
      )}
      {/* The provider refused to open its checkout or portal (goToProvider reported why). */}
      {checkout === "failed" && (
        <FormMessage tone="error">
          {t(opening === "portal" ? "portalFailed" : "checkoutFailed")}
        </FormMessage>
      )}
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
            <Quota
              id="members"
              label={t("members")}
              used={seats}
              limit={plan.limits.members}
              canUpgrade={canUpgrade}
            />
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
            <Quota
              id="projects"
              label={t("projects")}
              used={projects}
              limit={plan.limits.projects}
              canUpgrade={canUpgrade}
            />
          </dl>
          {account?.status === "past_due" && (
            <FormMessage tone="error">{t("paymentFailed")}</FormMessage>
          )}
          {canManage && accountAtProvider(account, billingProvider().id)?.customerId && (
            <PortalLink className={buttonVariants({ variant: "outline", className: "w-fit" })}>
              {t("manage")}
            </PortalLink>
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
        freeDays={freeDays}
        members={members}
      />
    </div>
  );
}

/** One limit of the plan: how much is used, and, once it's reached, what that means. */
async function Quota({
  id,
  label,
  used,
  limit,
  canUpgrade,
}: {
  id: string;
  label: string;
  used: number;
  limit: number;
  canUpgrade: boolean;
}) {
  const [t, tCommon] = await Promise.all([getTranslations("billing"), getTranslations("common")]);
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="grid gap-1.5 font-medium" data-testid={`usage-${id}`}>
        <span>{t("quota", { used, limit: formatLimit(limit, tCommon("unlimited")) })}</span>
        <UsageBar used={used} limit={limit} />
        {used >= limit && (
          <span className="font-normal text-muted-foreground">
            {t(canUpgrade ? "limitReachedUpgrade" : "limitReached")}
          </span>
        )}
      </dd>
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
