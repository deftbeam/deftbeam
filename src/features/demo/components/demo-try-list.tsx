import { ArrowRightIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppMessages } from "@/i18n/messages";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { env } from "@/lib/env";

// The demo's guided tour, on the dashboard. The order tells a story: create projects up to the
// Free plan's limit, upgrade with Stripe's test card, then invite with the higher seat limit.
export async function DemoTryList() {
  if (!env.DEMO_MODE) return null;
  const [t, tSample, locale] = await Promise.all([
    getTranslations("demo.tryList"),
    getTranslations("demo.sample"),
    getLocale(),
  ]);
  const otherLocale = routing.locales.find((option) => option !== locale) as Locale;
  const items: {
    key: keyof AppMessages["demo"]["tryList"]["items"];
    href: string;
    locale?: Locale;
  }[] = [
    { key: "project", href: "/projects" },
    { key: "upgrade", href: "/settings/billing" },
    { key: "invite", href: "/settings/members" },
    // The switch itself is in the banner; the members page shows who has which role.
    { key: "viewAs", href: "/settings/members" },
    { key: "language", href: "/dashboard", locale: otherLocale },
    { key: "inbox", href: "/inbox" },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-1" aria-label={t("title")}>
          {items.map((item, index) => (
            <li key={item.key}>
              <Link
                href={item.href}
                locale={item.locale}
                className="flex items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">
                  {index + 1}
                </span>
                <span className="grid gap-0.5">
                  <span className="font-medium">
                    {t(`items.${item.key}.title`, { name: tSample("teammate") })}
                  </span>
                  <span className="text-muted-foreground">{t(`items.${item.key}.body`)}</span>
                </span>
                <ArrowRightIcon className="mt-0.5 ml-auto size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
