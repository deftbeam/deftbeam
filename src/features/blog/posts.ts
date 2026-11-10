import "server-only";

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { MDXContent } from "mdx/types";

import { routing, type Locale } from "@/i18n/routing";

import {
  newestFirst,
  parsePostDetails,
  readingMinutes,
  showsDrafts,
  SLUG,
  type PostDetails,
} from "./post";

// The blog's posts: one MDX file per post and language, src/content/blog/<locale>/<slug>.mdx.
// The same file name in another language's folder is the post's translation. Everything here is
// read while the site is built ("use cache"), so every blog page is prerendered.

export type Post = PostDetails & {
  slug: string;
  locale: Locale;
  readingMinutes: number;
};

type PostModule = { default: MDXContent; post?: unknown };

const CONTENT = path.join(process.cwd(), "src", "content", "blog");

/** The addresses of the post files in a language's folder, drafts included. */
function slugsIn(locale: Locale): string[] {
  const folder = path.join(CONTENT, locale);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.slice(0, -".mdx".length))
    .filter((slug) => SLUG.test(slug));
}

/** The post's compiled module: its content (`default`) and details (`post`). */
export function importPost(locale: Locale, slug: string): Promise<PostModule> {
  return import(`@/content/blog/${locale}/${slug}.mdx`);
}

/** A post in a language, or null when it isn't there (or is a draft in a production build). */
export async function getPost(locale: Locale, slug: string): Promise<Post | null> {
  "use cache";
  if (!slugsIn(locale).includes(slug)) return null;
  const file = path.join("src", "content", "blog", locale, `${slug}.mdx`);
  const details = parsePostDetails((await importPost(locale, slug)).post, file);
  if (details.draft && !showsDrafts()) return null;
  const minutes = readingMinutes(readFileSync(path.join(process.cwd(), file), "utf8"));
  return { ...details, slug, locale, readingMinutes: minutes };
}

/** A language's posts, newest first. */
export async function getPosts(locale: Locale): Promise<Post[]> {
  "use cache";
  const posts = await Promise.all(slugsIn(locale).map((slug) => getPost(locale, slug)));
  return newestFirst(posts.filter((post): post is Post => post !== null));
}

/** The languages a post is published in. */
export async function postLanguages(slug: string): Promise<Locale[]> {
  "use cache";
  const found = await Promise.all(
    routing.locales.map(async (locale) => ((await getPost(locale, slug)) ? locale : null)),
  );
  return found.filter((locale): locale is Locale => locale !== null);
}

/** Every post's address, in any language. */
export async function allSlugs(): Promise<string[]> {
  "use cache";
  const posts = await Promise.all(routing.locales.map((locale) => getPosts(locale)));
  return [...new Set(posts.flat().map((post) => post.slug))].sort();
}
