import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/features/auth/components/form-message";
import { localPortalAction } from "@/features/billing/local-actions";
import { requireUser } from "@/lib/auth/session";
import { hasAccess } from "@/lib/billing/entitlements";
import { PLANS, SUBSCRIPTION_PLAN_IDS, type Interval } from "@/lib/billing/plans";
import { getBillingAccount, localBillingTools } from "@/lib/billing/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing.local");
  return { title: t("portalTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function LocalPortalPage(props: PageProps<"/[locale]/billing/local/portal">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LocalPortal {...props} />
    </Suspense>
  );
}

async function LocalPortal({ searchParams }: PageProps<"/[locale]/billing/local/portal">) {
  const [{ token }] = await Promise.all([searchParams, requireUser()]);
  const portal = typeof token === "string" ? localBillingTools()?.readPortalToken(token) : null;
  const [t, tPlans] = await Promise.all([
    getTranslations("billing.local"),
    getTranslations("plans"),
  ]);
  if (!portal) {
    return <FormMessage tone="error">{t("portalInvalid")}</FormMessage>;
  }

  const account = await getBillingAccount(portal.organizationId);
  const active = Boolean(account && hasAccess(account.status));
  const planName = (plan: string) =>
    plan in PLANS ? tPlans(`${plan as keyof typeof PLANS}.name`) : plan;
  const intervalName = (interval: string) => t(`interval.${interval as Interval}`);

  // One small form per action, all posting to the same server action.
  const action = (
    name: string,
    label: string,
    extra: Record<string, string> = {},
    destructive = false,
  ) => (
    <form action={localPortalAction}>
      <input type="hidden" name="token" value={token as string} />
      <input type="hidden" name="action" value={name} />
      {Object.entries(extra).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <Button type="submit" variant={destructive ? "destructive" : "outline"} className="w-full">
        {label}
      </Button>
    </form>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-xl font-semibold">{t("portalTitle")}</h1>
        </CardTitle>
        <CardDescription>
          {active && account
            ? t(account.cancelAt ? "summaryCanceling" : "summary", {
                plan: planName(account.plan),
                interval: intervalName(account.interval ?? "monthly"),
                status: account.status ?? "",
                quantity: account.quantity,
              })
            : t("noSubscription")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {active && account && (
          <>
            {SUBSCRIPTION_PLAN_IDS.flatMap((plan) =>
              (["monthly", "yearly"] as const)
                .filter((interval) => plan !== account.plan || interval !== account.interval)
                .map((interval) => (
                  <div key={`${plan}-${interval}`}>
                    {action(
                      "change-plan",
                      t("switchTo", { plan: planName(plan), interval: intervalName(interval) }),
                      { plan, interval },
                    )}
                  </div>
                )),
            )}
            {account.cancelAt
              ? action("resume", t("resume"))
              : action("cancel", t("cancelAtPeriodEnd"))}
            {account.status === "trialing" && (
              <>
                {action("trial-ending-soon", t("trialEndingSoon"))}
                {action("end-trial", t("endTrial"))}
              </>
            )}
            {account.status === "past_due"
              ? action("recover-payment", t("recover"))
              : action("fail-payment", t("fail"))}
            {action("end-now", t("endNow"), {}, true)}
          </>
        )}
        {/* A full page load, like returning from a real provider's portal. A client-side link
            is prefetched before the actions above run, and could show the plan from before them. */}
        <a href={portal.returnUrl} className={buttonVariants({ variant: "ghost" })}>
          {t("returnToApp")}
        </a>
      </CardContent>
    </Card>
  );
}
