import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { EntryContent } from "@/features/changelog/components/entry-content";
import { getEntries } from "@/features/changelog/entries";
import { localizedPath } from "@/i18n/paths";
import { routing } from "@/i18n/routing";
import { dayOf } from "@/lib/content/entries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/changelog">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "changelog" });
  const metadata = pageMetadata({
    path: "/changelog",
    locale,
    title: t("title"),
    description: t("description"),
  });
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      types: { "application/rss+xml": localizedPath("/changelog/feed", locale) },
    },
  };
}

// Every entry of the language in full, newest first, on one page: a changelog is scanned rather
// than read post by post. Each entry has an anchor (/changelog#<file name>), which the feed links
// to. Prerendered: entries are files read while the site is built.
export default async function ChangelogPage({ params }: PageProps<"/[locale]/changelog">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [entries, t, format] = await Promise.all([
    getEntries(locale),
    getTranslations({ locale, namespace: "changelog" }),
    getFormatter({ locale }),
  ]);

  return (
    <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-12 px-4 py-16 sm:px-6">
      <header className="grid gap-3">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-lg text-muted-foreground">{t("description")}</p>
        <a href={localizedPath("/changelog/feed", locale)} className="text-sm underline">
          {t("feed")}
        </a>
      </header>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ol className="grid gap-12" aria-label={t("entriesLabel")}>
          {entries.map((entry) => (
            <li key={entry.slug} className="border-t pt-10">
              <article id={entry.slug} className="grid scroll-mt-20 gap-4">
                <header className="grid gap-2">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <time dateTime={entry.date}>
                      {format.dateTime(dayOf(entry.date), { dateStyle: "long", timeZone: "UTC" })}
                    </time>
                    {entry.tag && <Badge variant="secondary">{t(`tags.${entry.tag}`)}</Badge>}
                    {entry.draft && <Badge variant="outline">{t("draft")}</Badge>}
                  </p>
                  <h2 className="font-heading text-2xl font-semibold">
                    <a href={`#${entry.slug}`} className="hover:underline">
                      {entry.title}
                    </a>
                  </h2>
                </header>
                <div className="prose max-w-none">
                  <EntryContent locale={locale} slug={entry.slug} />
                </div>
              </article>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
