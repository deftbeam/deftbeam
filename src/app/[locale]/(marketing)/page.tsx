import {
  CreditCardIcon,
  LayoutDashboardIcon,
  LockKeyholeIcon,
  MailIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { Faq } from "@/features/marketing/components/faq";
import { StartLink } from "@/features/marketing/components/start-link";
import { Link } from "@/i18n/navigation";
import { formatPrice, PLANS } from "@/lib/billing/plans";
import { env } from "@/lib/env";

// The landing page. Every section is plain data plus markup, with its text in the messages
// files (marketing.home): rewrite the copy for your product and delete the sections you don't
// need.

const FEATURES = [
  { key: "auth", icon: LockKeyholeIcon },
  { key: "teams", icon: UsersIcon },
  { key: "billing", icon: CreditCardIcon },
  { key: "email", icon: MailIcon },
  { key: "dashboard", icon: LayoutDashboardIcon },
  { key: "trust", icon: ShieldCheckIcon },
] as const;

const FAQ = ["free", "change", "billing", "data"] as const;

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

  return (
    <>
      <section className="mx-auto grid max-w-4xl justify-items-center gap-6 px-4 py-20 text-center sm:px-6 sm:py-28">
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {site("tagline")}
        </h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">{site("description")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <StartLink className={buttonVariants({ size: "lg" })}>
            {env.DEMO_MODE ? tDemo("tryLive") : t("getStartedFree")}
          </StartLink>
          <Link href="/pricing" className={buttonVariants({ size: "lg", variant: "outline" })}>
            {t("seePricing")}
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">
          {env.DEMO_MODE ? tDemo("noSignUp") : t("noCard")}
        </p>
      </section>

      <section aria-labelledby="features" className="border-t bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6">
          <div className="grid gap-2 text-center">
            <h2 id="features" className="font-heading text-3xl font-semibold tracking-tight">
              {t("featuresTitle")}
            </h2>
            <p className="text-muted-foreground">{t("featuresSubtitle")}</p>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature.key} className="grid gap-2 rounded-xl border bg-background p-6">
                <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <h3 className="font-medium">{t(`features.${feature.key}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`features.${feature.key}.body`)}</p>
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
            {t("pricingBody", { price: formatPrice(proMonthly, locale) })}
          </p>
          <Link href="/pricing" className={buttonVariants({ variant: "outline" })}>
            {t("comparePlans")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="faq" className="border-t">
        <div className="mx-auto grid max-w-3xl gap-8 px-4 py-20 sm:px-6">
          <h2 id="faq" className="text-center font-heading text-3xl font-semibold tracking-tight">
            {t("faqTitle")}
          </h2>
          <Faq items={faq} />
        </div>
      </section>

      <section className="border-t bg-muted/30">
        <div className="mx-auto grid max-w-3xl justify-items-center gap-4 px-4 py-20 text-center sm:px-6">
          <h2 className="font-heading text-3xl font-semibold tracking-tight">{t("readyTitle")}</h2>
          <p className="text-muted-foreground">{t("readyBody")}</p>
          <StartLink className={buttonVariants({ size: "lg" })}>
            {env.DEMO_MODE ? tDemo("tryLive") : t("getStartedFree")}
          </StartLink>
        </div>
      </section>
    </>
  );
}
