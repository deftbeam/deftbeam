import {
  CreditCardIcon,
  FolderKanbanIcon,
  LanguagesIcon,
  MailIcon,
  MoonIcon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { site } from "@/config/site";
import { StartDemoButton } from "@/features/demo/components/start-demo-button";
import { SANDBOX_HOURS } from "@/features/demo/limits";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("demo.page"), getLocale()]);
  return pageMetadata({
    path: "/demo",
    locale,
    title: t("metaTitle"),
    description: t("subtitle", { product: site.name }),
  });
}

const TOUR = [
  { key: "teams", icon: UsersIcon },
  { key: "billing", icon: CreditCardIcon },
  { key: "projects", icon: FolderKanbanIcon },
  { key: "languages", icon: LanguagesIcon },
  { key: "anywhere", icon: MoonIcon },
  { key: "emails", icon: MailIcon },
] as const;

// The public demo's front door (DEMO_MODE, docs/demo.md). A 404 everywhere else.
export default async function DemoPage() {
  if (!env.DEMO_MODE) notFound();
  const t = await getTranslations("demo.page");

  return (
    <>
      <section className="mx-auto grid max-w-3xl justify-items-center gap-6 px-4 py-20 text-center sm:px-6 sm:py-28">
        <p className="rounded-full border px-3 py-1 text-sm text-muted-foreground">{t("badge")}</p>
        <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {t("title", { product: site.name })}
        </h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          {t("subtitle", { product: site.name })}
        </p>
        <StartDemoButton />
        <p className="text-sm text-muted-foreground">{t("privacy", { hours: SANDBOX_HOURS })}</p>
      </section>

      <section aria-labelledby="demo-tour" className="border-t bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6">
          <div className="grid gap-2 text-center">
            <h2 id="demo-tour" className="font-heading text-3xl font-semibold tracking-tight">
              {t("tourTitle")}
            </h2>
            <p className="text-muted-foreground">{t("tourSubtitle")}</p>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {TOUR.map((item) => (
              <li
                key={item.key}
                className="grid content-start gap-2 rounded-xl border bg-background p-6"
              >
                <item.icon className="size-5 text-muted-foreground" aria-hidden />
                <h3 className="font-medium">{t(`tour.${item.key}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`tour.${item.key}.body`)}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/demo/emails" className={buttonVariants({ variant: "outline" })}>
              {t("seeEmails")}
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t">
        <div className="mx-auto grid max-w-3xl justify-items-center gap-4 px-4 py-20 text-center sm:px-6">
          <h2 className="font-heading text-3xl font-semibold tracking-tight">
            {t("readyTitle", { product: site.name })}
          </h2>
          <p className="text-muted-foreground">{t("readyBody")}</p>
          <a href={env.DEMO_CTA_URL} className={buttonVariants({ variant: "outline", size: "lg" })}>
            {t(`cta.${env.DEMO_CTA}`)}
          </a>
        </div>
      </section>
    </>
  );
}
