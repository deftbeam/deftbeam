import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { PricingPlans } from "@/features/billing/components/pricing-plans";
import { publicStartLinks } from "@/features/billing/components/public-start-links";
import { Faq } from "@/features/marketing/components/faq";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("marketing.pricing"), getLocale()]);
  return pageMetadata({
    path: "/pricing",
    locale,
    title: t("title"),
    description: t("metaDescription"),
  });
}

const FAQ = ["member", "cancel", "failed", "refunds"] as const;

export default async function PricingPage() {
  const t = await getTranslations("marketing.pricing");
  return (
    <div className="mx-auto grid max-w-6xl gap-16 px-4 py-20 sm:px-6">
      <div className="grid justify-items-center gap-3 text-center">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-xl text-lg text-muted-foreground">{t("subtitle")}</p>
      </div>
      <PricingPlans mode="public" startLinks={await publicStartLinks()} />
      <section aria-labelledby="pricing-faq" className="mx-auto grid w-full max-w-3xl gap-8">
        <h2 id="pricing-faq" className="text-center font-heading text-2xl font-semibold">
          {t("faqTitle")}
        </h2>
        <Faq
          items={FAQ.map((key) => ({
            question: t(`faq.${key}.question`),
            answer: t(`faq.${key}.answer`),
          }))}
        />
      </section>
    </div>
  );
}
