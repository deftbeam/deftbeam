import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { LegalPage } from "@/features/marketing/components/legal-page";
import { isPlaceholderLegalPage } from "@/features/marketing/legal";
import { pageMetadata } from "@/lib/seo";

const PATH = "/privacy";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("marketing.legal.privacy"), getLocale()]);
  return pageMetadata({
    path: PATH,
    locale,
    title: t("title"),
    description: t("intro", { product: site.name, company: site.company }),
    index: !isPlaceholderLegalPage(PATH),
  });
}

// PLACEHOLDER: replace with a policy reviewed for your business (in every language you offer;
// the text is in the messages files under marketing.legal.privacy), then take "/privacy" out of
// PLACEHOLDER_LEGAL_PAGES (src/features/marketing/legal.ts).
export default async function PrivacyPage() {
  const t = await getTranslations("marketing.legal.privacy");
  const email = () => (
    <a href={`mailto:${site.supportEmail}`} className="underline">
      {site.supportEmail}
    </a>
  );
  return (
    <LegalPage title={t("title")} placeholder={isPlaceholderLegalPage(PATH)}>
      <p>{t("intro", { product: site.name, company: site.company })}</p>
      <section className="grid gap-2">
        <h2>{t("collectTitle")}</h2>
        <ul>
          <li>{t("collectAccount")}</li>
          <li>{t("collectOrganizations")}</li>
          <li>{t("collectBilling")}</li>
          <li>{t("collectTechnical")}</li>
        </ul>
      </section>
      <section className="grid gap-2">
        <h2>{t("useTitle")}</h2>
        <p>{t("useBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("shareTitle")}</h2>
        <p>{t("shareBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("rightsTitle")}</h2>
        <p>{t("rightsBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("contactTitle")}</h2>
        <p>{t.rich("contactBody", { email })}</p>
      </section>
    </LegalPage>
  );
}
