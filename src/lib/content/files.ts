import "server-only";

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Locale } from "@/i18n/routing";

import { SLUG } from "./entries";

// Reading a collection's files while the site is built. Each collection imports its own MDX
// files (`import(\`@/content/blog/${locale}/${slug}.mdx\`)`): the bundler needs the folder
// spelled out to know which files to compile.

const CONTENT = path.join(process.cwd(), "src", "content");

/** The addresses (file names without .mdx) in a collection's language folder, drafts included. */
export function entrySlugs(collection: string, locale: Locale): string[] {
  const folder = path.join(CONTENT, collection, locale);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.slice(0, -".mdx".length))
    .filter((slug) => SLUG.test(slug));
}

/** The entry's file, relative to the project, as error messages name it. */
export function entryFile(collection: string, locale: Locale, slug: string): string {
  return path.join("src", "content", collection, locale, `${slug}.mdx`);
}

/** The entry's MDX source. */
export function entrySource(collection: string, locale: Locale, slug: string): string {
  return readFileSync(path.join(process.cwd(), entryFile(collection, locale, slug)), "utf8");
}
