import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { LegalPage } from "@/features/marketing/components/legal-page";
import { isPlaceholderLegalPage } from "@/features/marketing/legal";
import { pageMetadata } from "@/lib/seo";

const PATH = "/terms";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("marketing.legal.terms"), getLocale()]);
  return pageMetadata({
    path: PATH,
    locale,
    title: t("title"),
    description: t("intro", { product: site.name, company: site.company }),
    index: !isPlaceholderLegalPage(PATH),
  });
}

// PLACEHOLDER: replace with terms reviewed for your business (in every language you offer; the
// text is in the messages files under marketing.legal.terms), then take "/terms" out of
// PLACEHOLDER_LEGAL_PAGES (src/features/marketing/legal.ts).
export default async function TermsPage() {
  const t = await getTranslations("marketing.legal.terms");
  const names = { product: site.name, company: site.company };
  const email = () => (
    <a href={`mailto:${site.supportEmail}`} className="underline">
      {site.supportEmail}
    </a>
  );
  return (
    <LegalPage title={t("title")} placeholder={isPlaceholderLegalPage(PATH)}>
      <p>{t("intro", names)}</p>
      <section className="grid gap-2">
        <h2>{t("accountTitle")}</h2>
        <p>{t("accountBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("paymentTitle")}</h2>
        <ul>
          <li>{t("paymentBilled")}</li>
          <li>{t("paymentCancel")}</li>
          <li>{t("paymentRefunds")}</li>
        </ul>
      </section>
      <section className="grid gap-2">
        <h2>{t("useTitle")}</h2>
        <p>{t("useBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("contentTitle")}</h2>
        <p>{t("contentBody", names)}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("liabilityTitle")}</h2>
        <p>{t("liabilityBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("contactTitle")}</h2>
        <p>{t.rich("contactBody", { email })}</p>
      </section>
    </LegalPage>
  );
}
