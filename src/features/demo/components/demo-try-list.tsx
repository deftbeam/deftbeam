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
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("title")}>
          {items.map((item, index) => (
            <li key={item.key}>
              <Link
                href={item.href}
                locale={item.locale}
                className="group flex h-full flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/25 p-4 text-sm transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums">
                    {index + 1}
                  </span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </div>
                <div className="grid gap-1">
                  <span className="font-medium text-foreground">
                    {t(`items.${item.key}.title`, { name: tSample("teammate") })}
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {t(`items.${item.key}.body`)}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
