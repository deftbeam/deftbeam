import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { site } from "@/config/site";
import { supportedLocale } from "@/i18n/locale";
import { getTranslator } from "@/i18n/translator";
import { emailGallery } from "@/lib/email/gallery";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demo.emails");
  return { title: t("metaTitle") };
}

// Every email the app sends, as its recipients see it, in the page's language. The demo sends
// none, so this is where visitors see them. A 404 unless DEMO_MODE is on.
export default async function DemoEmailsPage() {
  if (!env.DEMO_MODE) notFound();
  const locale = supportedLocale(await getLocale());
  const [t, emails] = await Promise.all([
    getTranslations("demo.emails"),
    getTranslator(locale).then((translator) => emailGallery(translator, locale)),
  ]);

  return (
    <div className="mx-auto grid max-w-5xl gap-12 px-4 py-20 sm:px-6">
      <div className="grid justify-items-center gap-3 text-center">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          {t("subtitle", { product: site.name })}
        </p>
      </div>

      <nav aria-label={t("listLabel")}>
        <ul className="flex flex-wrap justify-center gap-2">
          {emails.map((email) => (
            <li key={email.id}>
              <a
                href={`#${email.id}`}
                className="block rounded-full border px-3 py-1 text-sm text-muted-foreground hover:text-foreground"
              >
                {t(`when.${email.id}.label`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {emails.map((email) => (
        <section
          key={email.id}
          id={email.id}
          aria-labelledby={`${email.id}-subject`}
          className="grid scroll-mt-20 gap-3"
        >
          <div className="grid gap-1">
            <h2 id={`${email.id}-subject`} className="font-heading text-xl font-semibold">
              {email.subject}
            </h2>
            <p className="text-sm text-muted-foreground">{t(`when.${email.id}.body`)}</p>
          </div>
          {/* A sandboxed frame keeps the email's own styles from touching the page, and its links
              from going anywhere. */}
          <iframe
            title={email.subject}
            srcDoc={email.html}
            sandbox=""
            className="h-[560px] w-full rounded-xl border"
          />
        </section>
      ))}
    </div>
  );
}
