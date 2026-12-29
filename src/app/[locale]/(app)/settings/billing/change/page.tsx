import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { FormMessage } from "@/components/form-message";
import { PageSkeleton } from "@/components/page-skeleton";
import { ContactDialog } from "@/components/contact-dialog";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startCheckout } from "@/features/billing/actions";
import { PaymentMode } from "@/features/billing/components/payment-mode";
import { PortalLink } from "@/features/billing/components/portal-link";
import { currentSubscription } from "@/features/billing/current-subscription";
import { planChangeOutcome } from "@/features/billing/plan-change";
import { ShownOrganizationField } from "@/features/organizations/components/shown-organization-field";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { accountAtProvider, hasAccess } from "@/lib/billing/entitlements";
import { decideChange } from "@/lib/billing/internal/plan-change-policy";
import { billableQuantity, INTERVALS, majorUnits, PAID_PLAN_IDS, PLANS } from "@/lib/billing/plans";
import { billingProvider, countMembers, getEntitlements } from "@/lib/billing/server";
import { snapshotFromAccount } from "@/lib/billing/internal/snapshot";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

const log = createLogger("billing");

// Confirms a plan change made in the app (providers with `planChange`: Stripe, Paddle) before it
// happens: the price the provider works out, then one button that makes the change, as the change
// policy says (decideChange() in lib/billing/internal/plan-change-policy.ts). A change the policy puts at
// the renewal isn't made here: the page says so and points to support.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing.change");
  return { title: t("metaTitle") };
}

export default function ChangePlanPage(props: PageProps<"/[locale]/settings/billing/change">) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} className="mx-0 max-w-xl" />}>
      <ChangePlan {...props} />
    </Suspense>
  );
}

const changeSchema = z.object({
  plan: z.enum(PAID_PLAN_IDS),
  interval: z.enum(INTERVALS),
  /** Set when the last confirmation failed at the provider (a declined card). */
  failed: z.literal("1").optional(),
});

async function ChangePlan({ searchParams }: PageProps<"/[locale]/settings/billing/change">) {
  const [{ organization, member }, params, locale] = await Promise.all([
    requireOrg(),
    searchParams,
    getLocale(),
  ]);
  if (!hasPermission(member, { billing: ["manage"] })) notFound();
  const billingPage = localizedPath("/settings/billing", locale as Locale);

  const provider = billingProvider();
  const [{ account, grant }, members] = await Promise.all([
    getEntitlements(organization.id),
    countMembers(organization.id),
  ]);
  const parsed = changeSchema.safeParse(params);
  const own = accountAtProvider(account, provider.id);
  // A provider that can't be asked can't price the change either, which the page then says.
  const current = own ? await currentSubscription(own).catch(() => snapshotFromAccount(own)) : null;
  // Anything else (no subscription, one another provider stored, a provider without in-app
  // changes, the plan it's already on) belongs on the billing page, which offers what's possible.
  if (!parsed.success || !provider.planChange || !current || !hasAccess(current.status)) {
    redirect(billingPage);
  }
  const { plan, interval } = parsed.data;
  const decision = decideChange(current, { plan, interval }, { grant });
  if ("refused" in decision && decision.refused === "same") redirect(billingPage);
  const quantity = billableQuantity(PLANS[plan], members);

  const [t, tPlans, format] = await Promise.all([
    getTranslations("billing.change"),
    getTranslations("plans"),
    getFormatter(),
  ]);
  const planName = (id: string) => (id in PLANS ? tPlans(`${id as keyof typeof PLANS}.name`) : id);
  // The same plan, billed another way: worded as that, not as a move to the plan they're on.
  const sameInterval = (current.interval ?? "monthly") === interval;
  const intervalOnly = plan === current.plan;
  const header = (
    <CardHeader>
      <CardTitle>
        <h2 id="change-plan-title">
          {t(intervalOnly ? "titleInterval" : "title", { plan: planName(plan), interval })}
        </h2>
      </CardTitle>
      <CardDescription>{t("description")}</CardDescription>
    </CardHeader>
  );
  const keep = (
    <Link href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
      {intervalOnly ? t("keepInterval", { interval: current.interval ?? "monthly" }) : t("keep")}
    </Link>
  );

  // Not made here: a payment is due (providers refuse changes then), the subscription is canceled
  // and is resumed first (in the provider's portal, or by support), or the change waits for the
  // renewal (a yearly subscription's downgrade), which support makes at the provider.
  if (!("when" in decision) || decision.when === "renewal") {
    const renewal = current.currentPeriodEnd
      ? format.dateTime(current.currentPeriodEnd, { dateStyle: "long" })
      : null;
    const canceling = "refused" in decision && decision.refused === "canceling";
    const givenDays = "refused" in decision && decision.refused === "givenDays";
    const subject = t("supportSubject", { plan: planName(plan), interval });
    return (
      <Card className="max-w-xl" role="region" aria-labelledby="change-plan-title">
        {header}
        <CardContent className="grid gap-5">
          {givenDays ? (
            <FormMessage tone="info">
              {t("givenDays", {
                from: planName(current.plan),
                to: planName(plan),
                date: current.trialEnd
                  ? format.dateTime(current.trialEnd, { dateStyle: "long" })
                  : "",
              })}
            </FormMessage>
          ) : "refused" in decision ? (
            <FormMessage tone="warning">
              {canceling && current.cancelAt
                ? t("canceling", {
                    date: format.dateTime(current.cancelAt, { dateStyle: "long" }),
                  })
                : t("unpaid")}
            </FormMessage>
          ) : (
            <FormMessage tone="info">
              {decision.direction === "upgrade"
                ? t("atRenewalUpgrade", { plan: planName(plan) })
                : t("atRenewal", { date: renewal ?? "" })}
            </FormMessage>
          )}
          <div className="flex flex-wrap gap-2">
            {canceling && <PortalLink className={buttonVariants()}>{t("manage")}</PortalLink>}
            {/* A plain <button> trigger: this is a server component, and Button isn't a client one. */}
            {("when" in decision || canceling || givenDays) && (
              <ContactDialog
                subject={subject}
                render={
                  <button
                    type="button"
                    className={buttonVariants({ variant: canceling ? "outline" : "default" })}
                  />
                }
              >
                {t("askSupport")}
              </ContactDialog>
            )}
            {keep}
          </div>
        </CardContent>
      </Card>
    );
  }

  const preview = await provider.planChange
    .preview({
      subscriptionId: current.subscriptionId,
      plan,
      interval,
      quantity,
      billing: decision.billing,
    })
    .catch(async (error: unknown) => {
      log.error("the payment provider didn't price a plan change", {
        organizationId: organization.id,
        plan,
        interval,
        error,
      });
      await reportError(
        error,
        { source: "request", request: { method: "GET", path: `${billingPage}/change` } },
        env,
      );
      return null;
    });
  // Without a price there's nothing to confirm: say so, with the way back.
  if (!preview) {
    return (
      <Card className="max-w-xl" role="region" aria-labelledby="change-plan-title">
        {header}
        <CardContent className="grid gap-5">
          <FormMessage tone="error">{t("noPrice")}</FormMessage>
          <div className="flex flex-wrap gap-2">{keep}</div>
        </CardContent>
      </Card>
    );
  }
  const money = (amount: number) =>
    format.number(majorUnits(amount, preview.currency), {
      style: "currency",
      currency: preview.currency,
    });
  const outcome = planChangeOutcome(preview);
  const trialing = current.status === "trialing";

  return (
    <Card className="max-w-xl" role="region" aria-labelledby="change-plan-title">
      {header}
      <CardContent className="grid gap-5">
        {parsed.data.failed && <FormMessage tone="error">{t("failed")}</FormMessage>}
        <dl className="grid gap-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{t("from")}</dt>
          <dd>
            {current.interval
              ? t("planLine", { plan: planName(current.plan), interval: current.interval })
              : planName(current.plan)}
          </dd>
          <dt className="text-muted-foreground">{t("to")}</dt>
          <dd>
            {t("planLine", { plan: planName(plan), interval })}
            {PLANS[plan].pricing === "perMember" && ` ${t("members", { count: quantity })}`}
          </dd>
          <dt className="text-muted-foreground">{t("now")}</dt>
          <dd className="font-medium" data-testid="plan-change-now">
            {outcome.kind === "charge"
              ? t(sameInterval ? "chargedNow" : "chargedNowYear", { amount: money(outcome.amount) })
              : outcome.kind === "credit"
                ? decision.billing === "nextInvoice"
                  ? t("creditedNext", { amount: money(outcome.amount) })
                  : t("creditedNow", { amount: money(outcome.amount) })
                : trialing
                  ? t("trialNow")
                  : t("nothingNow")}
          </dd>
          {preview.next && (
            <>
              <dt className="text-muted-foreground">{t("next")}</dt>
              <dd>
                {t("nextLine", {
                  amount: money(preview.next.amount),
                  date: format.dateTime(preview.next.date, { dateStyle: "long" }),
                })}
              </dd>
            </>
          )}
        </dl>
        {decision.direction === "downgrade" && !trialing && (
          <p className="text-sm">{t("downgradeNow", { plan: planName(current.plan) })}</p>
        )}
        {/* They'd pay for what they have for free: a plan change, unlike a first checkout, starts no
            free days (trialDaysFor()). */}
        {grant && outcome.kind === "charge" && PLANS[plan].rank <= PLANS[grant.plan].rank && (
          <FormMessage tone="warning">
            {t("stillFree", {
              plan: planName(grant.plan),
              date: format.dateTime(grant.endsAt, { dateStyle: "long", timeZone: "UTC" }),
            })}
          </FormMessage>
        )}
        <p className="text-sm text-muted-foreground">{t("providerNote")}</p>
        <PaymentMode />
        <div className="flex flex-wrap gap-2">
          <form action={startCheckout}>
            <ShownOrganizationField />
            <input type="hidden" name="plan" value={plan} />
            <input type="hidden" name="interval" value={interval} />
            {/* How it's billed, as shown here: if that changes meanwhile, the page asks again. */}
            <input type="hidden" name="confirmed" value={decision.billing} />
            <SubmitButton>
              {outcome.kind === "charge"
                ? t("confirmPay", { amount: money(outcome.amount) })
                : t("confirm")}
            </SubmitButton>
          </form>
          {keep}
        </div>
      </CardContent>
    </Card>
  );
}
