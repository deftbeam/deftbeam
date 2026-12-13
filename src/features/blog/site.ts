import "server-only";

import { getTranslations } from "next-intl/server";

import type { SitemapPage } from "@/features/site-extensions";
import { routing } from "@/i18n/routing";

import { allSlugs, getPost, postLanguages } from "./posts";

// What the blog adds to the marketing site (listed in src/features/site-extensions.ts).

/** "Blog" in the header and footer. */
export async function blogLink() {
  const t = await getTranslations("blog");
  return { href: "/blog", label: t("nav") };
}

/** /blog in every language, and each post in the languages it's written in. */
export async function blogSitemap(): Promise<SitemapPage[]> {
  const posts = await Promise.all(
    (await allSlugs()).map(async (slug) => {
      const locales = await postLanguages(slug);
      const post = await getPost(locales[0]!, slug);
      return { path: `/blog/${slug}`, locales, lastModified: post?.date };
    }),
  );
  return [{ path: "/blog", locales: routing.locales }, ...posts];
}
