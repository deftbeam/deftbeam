import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormMessage } from "@/features/auth/components/form-message";
import { payLocalCheckout, payLocalPurchase } from "@/features/billing/local-actions";
import { requireUser } from "@/lib/auth/session";
import { formatPrice, PLANS } from "@/lib/billing/plans";
import { localBillingTools } from "@/lib/billing/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing.local");
  return { title: t("checkoutTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function LocalCheckoutPage(props: PageProps<"/[locale]/billing/local/checkout">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LocalCheckout {...props} />
    </Suspense>
  );
}

async function LocalCheckout({ searchParams }: PageProps<"/[locale]/billing/local/checkout">) {
  const [{ token }, user] = await Promise.all([searchParams, requireUser()]);
  const tools = localBillingTools();
  const checkout = typeof token === "string" ? tools?.readCheckoutToken(token) : null;
  const purchase = typeof token === "string" ? tools?.readPurchaseToken(token) : null;
  const [t, tPlans, locale] = await Promise.all([
    getTranslations("billing.local"),
    getTranslations("plans"),
    getLocale(),
  ]);

  // A one-time purchase (createPurchaseCheckout), such as a pack of credits.
  if (purchase) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="font-heading text-xl font-semibold">{t("checkoutTitle")}</h1>
          </CardTitle>
          <CardDescription>
            {t("purchase", { product: purchase.product.id, units: purchase.product.units })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">{t("product")}</dt>
            <dd>{purchase.product.id}</dd>
            <dt className="text-muted-foreground">{t("price")}</dt>
            <dd>{t("oneTime", { price: formatPrice(purchase.product.priceCents, locale) })}</dd>
            <dt className="text-muted-foreground">{t("email")}</dt>
            <dd>{user.email}</dd>
          </dl>
          <form action={payLocalPurchase} className="grid gap-3">
            <input type="hidden" name="token" value={token as string} />
            <Button type="submit" size="lg">
              {t("pay")}
            </Button>
            <Link href={purchase.cancelUrl} className={buttonVariants({ variant: "ghost" })}>
              {t("cancel")}
            </Link>
          </form>
        </CardContent>
      </Card>
    );
  }

  if (!checkout) {
    return <FormMessage tone="error">{t("checkoutInvalid")}</FormMessage>;
  }

  const plan = PLANS[checkout.plan];
  const planName = tPlans(`${plan.id}.name`);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-xl font-semibold">{t("checkoutTitle")}</h1>
        </CardTitle>
        <CardDescription>
          {t("subscribe", { plan: planName, interval: checkout.interval })}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted-foreground">{t("plan")}</dt>
          <dd>{planName}</dd>
          <dt className="text-muted-foreground">{t("price")}</dt>
          <dd>
            {t("perInterval", {
              price: formatPrice(plan.price![checkout.interval] * checkout.quantity, locale),
              interval: checkout.interval,
            })}
            {plan.pricing === "perMember" && (
              <span className="block text-muted-foreground">
                {t("perMemberBreakdown", {
                  count: checkout.quantity,
                  price: formatPrice(plan.price![checkout.interval], locale),
                })}
              </span>
            )}
          </dd>
          {checkout.trialDays > 0 && (
            <>
              <dt className="text-muted-foreground">{t("trial")}</dt>
              <dd>{t("trialTerms", { days: checkout.trialDays })}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t("email")}</dt>
          <dd>{user.email}</dd>
        </dl>
        <form action={payLocalCheckout} className="grid gap-3">
          <input type="hidden" name="token" value={token as string} />
          <Button type="submit" size="lg">
            {t("pay")}
          </Button>
          <Link href={checkout.cancelUrl} className={buttonVariants({ variant: "ghost" })}>
            {t("cancel")}
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}
