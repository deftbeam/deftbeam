import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";

import { PostContent } from "@/features/blog/components/post-content";
import { allSlugs, getPost, postLanguages } from "@/features/blog/posts";
import { Link } from "@/i18n/navigation";
import { localizedPath } from "@/i18n/paths";
import { LANGUAGE_TAGS, LOCALE_NAMES, routing, type Locale } from "@/i18n/routing";
import { env } from "@/lib/env";

// Every post's address in every language: where a post isn't translated, the page says which
// languages it's in (the language switcher leads here), instead of a 404.
// generateStaticParams must return at least one entry, so a blog with no posts yet gets one
// address that is a 404.
const NO_POSTS = "no-posts";

export async function generateStaticParams() {
  const slugs = await allSlugs();
  return (slugs.length > 0 ? slugs : [NO_POSTS]).map((slug) => ({ slug }));
}

async function find(params: PageProps<"/[locale]/blog/[slug]">["params"]) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [post, languages] = await Promise.all([getPost(locale, slug), postLanguages(slug)]);
  if (!post && languages.length === 0) notFound();
  return { locale, slug, post, languages };
}

const absolute = (href: string, locale: Locale) =>
  new URL(localizedPath(href, locale), env.NEXT_PUBLIC_APP_URL).toString();

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/blog/[slug]">): Promise<Metadata> {
  const { locale, slug, post, languages } = await find(params);
  const href = `/blog/${slug}`;
  if (!post) {
    const t = await getTranslations({ locale, namespace: "blog" });
    return { title: t("notTranslatedTitle"), robots: { index: false } };
  }
  return {
    title: post.title,
    description: post.description,
    authors: [{ name: post.author }],
    alternates: {
      canonical: absolute(href, locale),
      languages: Object.fromEntries(
        languages.map((language) => [LANGUAGE_TAGS[language], absolute(href, language)]),
      ),
    },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.description,
      publishedTime: post.date,
      authors: [post.author],
      ...(post.image && { images: [{ url: post.image, width: 1200, height: 630 }] }),
    },
    ...(post.draft && { robots: { index: false } }),
  };
}

// The address is read inside Suspense, so navigating here stays instant (partial prefetching);
// every post's page is still prerendered from generateStaticParams. An unknown address (or a
// draft, in production) shows the 404 page, marked noindex.
export default function PostPage({ params }: PageProps<"/[locale]/blog/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PostView params={params} />
    </Suspense>
  );
}

async function PostView({ params }: Pick<PageProps<"/[locale]/blog/[slug]">, "params">) {
  const { locale, slug, post, languages } = await find(params);
  const [t, format] = await Promise.all([
    getTranslations({ locale, namespace: "blog" }),
    getFormatter({ locale }),
  ]);
  const translations = languages.filter((language) => language !== locale);
  const back = (
    <Link href="/blog" className="text-sm text-muted-foreground hover:underline">
      {t("back")}
    </Link>
  );

  if (!post) {
    return (
      <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-16 sm:px-6">
        {back}
        <h1 className="font-heading text-3xl font-semibold">{t("notTranslatedTitle")}</h1>
        <p className="text-muted-foreground">
          {t("notTranslated", { languages: translations.map((l) => LOCALE_NAMES[l]).join(", ") })}
        </p>
        <ul className="flex flex-wrap gap-4">
          {translations.map((language) => (
            <li key={language}>
              <Link href={`/blog/${slug}`} locale={language} lang={language} className="underline">
                {t("readIn", { language: LOCALE_NAMES[language] })}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const published = new Date(`${post.date}T00:00:00Z`);
  // Structured data for search engines (schema.org BlogPosting).
  const structured = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    author: { "@type": "Person", name: post.author },
    inLanguage: LANGUAGE_TAGS[locale],
    mainEntityOfPage: absolute(`/blog/${slug}`, locale),
    ...(post.image && { image: new URL(post.image, env.NEXT_PUBLIC_APP_URL).toString() }),
  };

  return (
    <article className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-8 px-4 py-16 sm:px-6">
      <script
        type="application/ld+json"
        // JSON.stringify escapes quotes; "<" is escaped too so the text can't close the tag.
        dangerouslySetInnerHTML={{
          // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
      <header className="grid gap-4">
        {back}
        <h1 className="font-heading text-4xl font-semibold tracking-tight">{post.title}</h1>
        <p className="text-sm text-muted-foreground">
          {t("meta", {
            date: format.dateTime(published, { dateStyle: "long", timeZone: "UTC" }),
            author: post.author,
            minutes: post.readingMinutes,
          })}
          {post.draft && ` · ${t("draft")}`}
        </p>
        {translations.length > 0 && (
          <p className="text-sm">
            {translations.map((language) => (
              <Link
                key={language}
                href={`/blog/${slug}`}
                locale={language}
                lang={language}
                className="mr-4 underline"
              >
                {t("readIn", { language: LOCALE_NAMES[language] })}
              </Link>
            ))}
          </p>
        )}
        {post.image && (
          <Image
            src={post.image}
            alt=""
            width={1200}
            height={630}
            className="rounded-lg border"
            priority
          />
        )}
      </header>
      <div className="prose max-w-none">
        <PostContent locale={locale} slug={slug} />
      </div>
    </article>
  );
}
