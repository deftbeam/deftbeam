import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { getPosts } from "@/features/blog/posts";
import { localizedPath } from "@/i18n/paths";
import { LANGUAGE_TAGS, routing } from "@/i18n/routing";
import { env } from "@/lib/env";

// The blog's RSS feed in each language, /blog/feed and /zh/blog/feed, built with the site. (No
// ".xml" ending: the proxy, which adds the language, skips addresses that look like files.)

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

const escape = (text: string) => text.replace(/[<>&'"]/g, (char) => `&#${char.charCodeAt(0)};`);

export async function GET(_request: Request, { params }: RouteContext<"/[locale]/blog/feed">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return new Response(null, { status: 404 });
  const [posts, t] = await Promise.all([
    getPosts(locale),
    getTranslations({ locale, namespace: "blog" }),
  ]);
  const url = (href: string) => new URL(localizedPath(href, locale), env.NEXT_PUBLIC_APP_URL);

  const items = posts
    .filter((post) => !post.draft)
    .map((post) => {
      const link = url(`/blog/${post.slug}`).toString();
      return `    <item>
      <title>${escape(post.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <description>${escape(post.description)}</description>
      <dc:creator>${escape(post.author)}</dc:creator>
      <pubDate>${new Date(`${post.date}T00:00:00Z`).toUTCString()}</pubDate>
    </item>`;
    });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escape(`${t("title")} | ${site.name}`)}</title>
    <link>${url("/blog").toString()}</link>
    <description>${escape(t("description"))}</description>
    <language>${LANGUAGE_TAGS[locale]}</language>
${items.join("\n")}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
