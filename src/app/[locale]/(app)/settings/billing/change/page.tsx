import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startCheckout } from "@/features/billing/actions";
import { ConfirmPlanChangeButton } from "@/features/billing/components/confirm-plan-change-button";
import { majorUnits, planChangeOutcome } from "@/features/billing/plan-change";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { hasAccess } from "@/lib/billing/entitlements";
import { billableQuantity, INTERVALS, PAID_PLAN_IDS, PLANS } from "@/lib/billing/plans";
import { billingProvider, countMembers, getBillingAccount } from "@/lib/billing/server";

// Confirms a plan change made in the app (providers with `planChange`, such as Paddle) before it
// happens: the price the provider works out, then one button that makes the change. Stripe's
// customer portal shows its own confirmation, so with Stripe nobody lands here.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing.change");
  return { title: t("metaTitle") };
}

export default function ChangePlanPage(props: PageProps<"/[locale]/settings/billing/change">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ChangePlan {...props} />
    </Suspense>
  );
}

const changeSchema = z.object({
  plan: z.enum(PAID_PLAN_IDS),
  interval: z.enum(INTERVALS),
});

async function ChangePlan({ searchParams }: PageProps<"/[locale]/settings/billing/change">) {
  const [{ organization, member }, params, locale] = await Promise.all([
    requireOrg(),
    searchParams,
    getLocale(),
  ]);
  if (!hasPermission(member.role, { billing: ["manage"] })) notFound();
  const billingPage = localizedPath("/settings/billing", locale as Locale);

  const provider = billingProvider();
  const [account, members] = await Promise.all([
    getBillingAccount(organization.id),
    countMembers(organization.id),
  ]);
  const parsed = changeSchema.safeParse(params);
  // Anything else (no subscription, a provider without in-app changes, the plan it's already
  // on) belongs on the billing page, which offers what's possible.
  if (
    !parsed.success ||
    !provider.planChange ||
    !account?.subscriptionId ||
    !hasAccess(account.status) ||
    (parsed.data.plan === account.plan && parsed.data.interval === account.interval)
  ) {
    redirect(billingPage);
  }
  const { plan, interval } = parsed.data;
  const quantity = billableQuantity(PLANS[plan], members);
  const preview = await provider.planChange.preview({
    subscriptionId: account.subscriptionId,
    plan,
    interval,
    quantity,
  });

  const [t, tPlans, format] = await Promise.all([
    getTranslations("billing.change"),
    getTranslations("plans"),
    getFormatter(),
  ]);
  const money = (amount: number) =>
    format.number(majorUnits(amount, preview.currency), {
      style: "currency",
      currency: preview.currency,
    });
  const planName = (id: string) => (id in PLANS ? tPlans(`${id as keyof typeof PLANS}.name`) : id);
  const outcome = planChangeOutcome(preview);
  const trialing = account.status === "trialing";

  return (
    <Card className="max-w-xl" role="region" aria-labelledby="change-plan-title">
      <CardHeader>
        <CardTitle>
          <h2 id="change-plan-title">{t("title", { plan: planName(plan) })}</h2>
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{t("from")}</dt>
          <dd>
            {account.interval
              ? t("planLine", { plan: planName(account.plan), interval: account.interval })
              : planName(account.plan)}
          </dd>
          <dt className="text-muted-foreground">{t("to")}</dt>
          <dd>
            {t("planLine", { plan: planName(plan), interval })}
            {PLANS[plan].pricing === "perMember" && ` ${t("members", { count: quantity })}`}
          </dd>
          <dt className="text-muted-foreground">{t("now")}</dt>
          <dd className="font-medium" data-testid="plan-change-now">
            {outcome.kind === "charge"
              ? t("chargedNow", { amount: money(outcome.amount) })
              : outcome.kind === "credit"
                ? t("creditedNow", { amount: money(outcome.amount) })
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
        <p className="text-sm text-muted-foreground">{t("providerNote")}</p>
        <div className="flex flex-wrap gap-2">
          <form action={startCheckout}>
            <input type="hidden" name="plan" value={plan} />
            <input type="hidden" name="interval" value={interval} />
            <input type="hidden" name="confirmed" value="yes" />
            <ConfirmPlanChangeButton>
              {outcome.kind === "charge"
                ? t("confirmPay", { amount: money(outcome.amount) })
                : t("confirm")}
            </ConfirmPlanChangeButton>
          </form>
          <Link href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
            {t("keep")}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
