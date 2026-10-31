import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { LegalPage } from "@/features/marketing/components/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.legal.terms");
  return { title: t("title") };
}

// PLACEHOLDER: replace with terms reviewed for your business (in every language you offer; the
// text is in the messages files under marketing.legal.terms), then remove `placeholder`.
export default async function TermsPage() {
  const t = await getTranslations("marketing.legal.terms");
  const names = { product: site.name, company: site.company };
  const email = () => (
    <a href={`mailto:${site.supportEmail}`} className="underline">
      {site.supportEmail}
    </a>
  );
  return (
    <LegalPage title={t("title")} placeholder>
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
