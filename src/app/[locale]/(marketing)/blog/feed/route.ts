import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { getPosts } from "@/features/blog/posts";
import { localizedPath } from "@/i18n/paths";
import { LANGUAGE_TAGS, routing } from "@/i18n/routing";
import { rssFeed } from "@/lib/content/feed";
import { env } from "@/lib/env";

// The blog's RSS feed in each language, /blog/feed and /zh/blog/feed, built with the site.

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function GET(_request: Request, { params }: RouteContext<"/[locale]/blog/feed">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return new Response(null, { status: 404 });
  const [posts, t] = await Promise.all([
    getPosts(locale),
    getTranslations({ locale, namespace: "blog" }),
  ]);
  const url = (href: string) =>
    new URL(localizedPath(href, locale), env.NEXT_PUBLIC_APP_URL).toString();

  return rssFeed({
    title: `${t("title")} | ${site.name}`,
    link: url("/blog"),
    description: t("description"),
    language: LANGUAGE_TAGS[locale],
    items: posts
      .filter((post) => !post.draft)
      .map((post) => ({
        title: post.title,
        link: url(`/blog/${post.slug}`),
        description: post.description,
        author: post.author,
        date: post.date,
      })),
  });
}
