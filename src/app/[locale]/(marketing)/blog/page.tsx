import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { getPosts } from "@/features/blog/posts";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/i18n/paths";
import { routing } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/blog">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "blog" });
  const metadata = pageMetadata({
    path: "/blog",
    locale,
    title: t("title"),
    description: t("description"),
  });
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      types: { "application/rss+xml": localizedPath("/blog/feed", locale) },
    },
  };
}

// The language's posts, newest first. Prerendered: posts are files read while the site is built.
export default async function BlogPage({ params }: PageProps<"/[locale]/blog">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [posts, t, format] = await Promise.all([
    getPosts(locale),
    getTranslations({ locale, namespace: "blog" }),
    getFormatter({ locale }),
  ]);

  return (
    <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-10 px-4 py-16 sm:px-6">
      <header className="grid gap-3">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-lg text-muted-foreground">{t("description")}</p>
        <a href={localizedPath("/blog/feed", locale)} className="text-sm underline">
          {t("feed")}
        </a>
      </header>
      {posts.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="grid gap-8" aria-label={t("postsLabel")}>
          {posts.map((post) => (
            <li key={post.slug}>
              <article className="grid gap-2">
                <h2 className="font-heading text-2xl font-semibold">
                  <Link href={`/blog/${post.slug}`} className="hover:underline">
                    {post.title}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("meta", {
                    date: format.dateTime(new Date(`${post.date}T00:00:00Z`), {
                      dateStyle: "long",
                      timeZone: "UTC",
                    }),
                    author: post.author,
                    minutes: post.readingMinutes,
                  })}
                  {post.draft && ` · ${t("draft")}`}
                </p>
                <p>{post.description}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
