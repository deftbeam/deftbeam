import {
  ArrowRightIcon,
  CheckIcon,
  CreditCardIcon,
  LayoutDashboardIcon,
  LockKeyholeIcon,
  MailIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { theme } from "@/config/theme";
import { Faq } from "@/features/marketing/components/faq";
import { HeroPreview } from "@/features/marketing/components/hero-preview";
import { StartLink } from "@/features/marketing/components/start-link";
import { Link } from "@/i18n/navigation";
import { formatPrice, PLANS, yearlyFreeMonths } from "@/lib/billing/plans";
import { env } from "@/lib/env";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("site"), getLocale()]);
  return pageMetadata({
    path: "/",
    locale,
    title: { absolute: site.name },
    description: t("description"),
  });
}

// The landing page. Every section is plain data plus markup, with its text in the messages
// files (marketing.home): rewrite the copy for your product and delete the sections you don't
// need. Switch `theme.heroLayout` in src/config/theme.ts between "centered" and "split".

const HIGHLIGHTS = ["tenants", "billing", "tested"] as const;

const FEATURES = [
  { key: "auth", icon: LockKeyholeIcon, span: "lg:col-span-3" },
  { key: "teams", icon: UsersIcon, span: "lg:col-span-3" },
  { key: "billing", icon: CreditCardIcon, span: "lg:col-span-2" },
  { key: "email", icon: MailIcon, span: "lg:col-span-2" },
  { key: "dashboard", icon: LayoutDashboardIcon, span: "lg:col-span-2" },
  { key: "trust", icon: ShieldCheckIcon, span: "sm:col-span-2 lg:col-span-6" },
] as const;

const FAQ = ["free", "change", "billing", "data"] as const;

/**
 * Splits a tagline at its first comma (English or Chinese) so the second clause can carry the
 * brand accent color without altering the heading's full accessible text.
 */
function splitTagline(text: string): [string, string] | null {
  const match = /^(.*?[,，]\s*)(.+)$/.exec(text);
  return match ? [match[1]!, match[2]!] : null;
}

export default async function LandingPage() {
  const t = await getTranslations("marketing.home");
  const tDemo = await getTranslations("demo.home");
  const site = await getTranslations("site");
  const locale = await getLocale();
  const proMonthly = PLANS.pro.price!.monthly;
  const faq = FAQ.map((key) => ({
    question: t(`faq.${key}.question`),
    answer: t(`faq.${key}.answer`, PLANS.free.limits),
  }));
  const tagline = site("tagline");
  const headlineParts = splitTagline(tagline);
  const previewLabels = {
    workspace: t("preview.workspace"),
    planBadge: t("preview.planBadge"),
    navDashboard: t("preview.navDashboard"),
    navProjects: t("preview.navProjects"),
    navSettings: t("preview.navSettings"),
    chartTitle: t("preview.chartTitle"),
    chartSeriesPrimary: t("preview.chartSeriesPrimary"),
    chartSeriesSecondary: t("preview.chartSeriesSecondary"),
    metricStatus: t("preview.metricStatus"),
    statTenants: t("preview.statTenants"),
    statUptime: t("preview.statUptime"),
    statSync: t("preview.statSync"),
    statSyncValue: t("preview.statSyncValue"),
  };

  const isSplit = theme.heroLayout === "split";

  return (
    <>
      <section className="hero-ambient">
        <div
          className={cn(
            "mx-auto px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-24",
            isSplit
              ? "grid max-w-6xl items-center gap-12 lg:grid-cols-12"
              : "grid max-w-5xl justify-items-center gap-8 text-center",
          )}
        >
          <div
            className={cn(
              "grid gap-5",
              isSplit ? "lg:col-span-6" : "max-w-3xl justify-items-center",
            )}
          >
            <ul
              className={cn("flex flex-wrap gap-2", isSplit ? "justify-start" : "justify-center")}
            >
              {HIGHLIGHTS.map((key) => (
                <li
                  key={key}
                  className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-2xs ring-1 ring-foreground/10"
                >
                  <CheckIcon className="size-3.5 text-primary" aria-hidden />
                  <span>{t(`highlights.${key}`)}</span>
                </li>
              ))}
            </ul>

            <h1 className="font-heading text-4xl font-bold tracking-tight text-balance sm:text-5xl sm:leading-[1.12]">
              {headlineParts ? (
                <>
                  {headlineParts[0]}
                  <span className="text-brand-gradient">{headlineParts[1]}</span>
                </>
              ) : (
                tagline
              )}
            </h1>

            <p className={cn("text-lg text-pretty text-muted-foreground", !isSplit && "max-w-2xl")}>
              {site("description")}
            </p>

            <div
              className={cn(
                "flex flex-wrap gap-3 pt-1",
                isSplit ? "justify-start" : "justify-center",
              )}
            >
              <StartLink className={buttonVariants({ size: "lg" })}>
                {env.DEMO_MODE ? tDemo("tryLive") : t("getStartedFree")}
                <ArrowRightIcon aria-hidden />
              </StartLink>
              <Link href="/pricing" className={buttonVariants({ size: "lg", variant: "outline" })}>
                {t("seePricing")}
              </Link>
            </div>

            <p className="text-sm text-muted-foreground">
              {env.DEMO_MODE ? tDemo("noSignUp") : t("noCard")}
            </p>
          </div>

          <div className={cn("w-full", isSplit ? "lg:col-span-6" : "pt-4")}>
            <HeroPreview labels={previewLabels} compact={isSplit} />
          </div>
        </div>
      </section>

      <section aria-labelledby="features" className="border-t bg-muted/35">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6">
          <div className="mx-auto grid max-w-2xl gap-2 text-center">
            <h2 id="features" className="font-heading text-3xl font-semibold tracking-tight">
              {t("featuresTitle")}
            </h2>
            <p className="text-muted-foreground">{t("featuresSubtitle")}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {FEATURES.map((feature) => (
              <li
                key={feature.key}
                className={cn(
                  "grid content-start gap-3 rounded-2xl bg-card p-6 shadow-card ring-1 ring-foreground/8 transition-shadow hover:ring-primary/30 dark:ring-foreground/10",
                  feature.span,
                )}
              >
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="font-heading text-base font-semibold">
                  {t(`features.${feature.key}.title`)}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(`features.${feature.key}.body`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="pricing-teaser" className="border-t">
        <div className="mx-auto grid max-w-3xl justify-items-center gap-4 px-4 py-20 text-center sm:px-6">
          <h2 id="pricing-teaser" className="font-heading text-3xl font-semibold tracking-tight">
            {t("pricingTitle")}
          </h2>
          <p className="text-muted-foreground">
            {t("pricingBody", {
              price: formatPrice(proMonthly, locale),
              months: yearlyFreeMonths(),
            })}
          </p>
          <Link href="/pricing" className={buttonVariants({ variant: "outline", size: "lg" })}>
            {t("comparePlans")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="faq" className="border-t bg-muted/30">
        <div className="mx-auto grid max-w-3xl gap-8 px-4 py-20 sm:px-6">
          <h2 id="faq" className="text-center font-heading text-3xl font-semibold tracking-tight">
            {t("faqTitle")}
          </h2>
          <Faq items={faq} />
        </div>
      </section>

      <section className="border-t py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="hero-ambient grid justify-items-center gap-4 rounded-2xl bg-card px-6 py-14 text-center shadow-card ring-1 ring-foreground/10 sm:px-12">
            <h2 className="font-heading text-3xl font-semibold tracking-tight">
              {t("readyTitle")}
            </h2>
            <p className="max-w-xl text-muted-foreground">{t("readyBody")}</p>
            <StartLink className={buttonVariants({ size: "lg" })}>
              {env.DEMO_MODE ? tDemo("tryLive") : t("getStartedFree")}
              <ArrowRightIcon aria-hidden />
            </StartLink>
          </div>
        </div>
      </section>
    </>
  );
}
