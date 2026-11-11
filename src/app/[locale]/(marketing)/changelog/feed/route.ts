import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { getEntries } from "@/features/changelog/entries";
import { localizedPath } from "@/i18n/paths";
import { LANGUAGE_TAGS, routing } from "@/i18n/routing";
import { rssFeed } from "@/lib/content/feed";
import { env } from "@/lib/env";

// The changelog's RSS feed in each language, /changelog/feed and /zh/changelog/feed, built with
// the site. Each item links to its entry's anchor on /changelog.

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function GET(_request: Request, { params }: RouteContext<"/[locale]/changelog/feed">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return new Response(null, { status: 404 });
  const [entries, t] = await Promise.all([
    getEntries(locale),
    getTranslations({ locale, namespace: "changelog" }),
  ]);
  const page = new URL(localizedPath("/changelog", locale), env.NEXT_PUBLIC_APP_URL).toString();

  return rssFeed({
    title: `${t("title")} | ${site.name}`,
    link: page,
    description: t("description"),
    language: LANGUAGE_TAGS[locale],
    items: entries
      .filter((entry) => !entry.draft)
      .map((entry) => ({
        title: entry.title,
        link: `${page}#${entry.slug}`,
        date: entry.date,
        ...(entry.tag && { category: t(`tags.${entry.tag}`) }),
      })),
  });
}
