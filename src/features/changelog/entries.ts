import "server-only";

import type { MDXContent } from "mdx/types";

import { routing, type Locale } from "@/i18n/routing";
import { newestFirst, showsDrafts } from "@/lib/content/entries";
import { entryFile, entrySlugs } from "@/lib/content/files";

import { entryDate, parseEntryDetails, type EntryDetails } from "./entry";

// The changelog's entries: one MDX file per change and language,
// src/content/changelog/<locale>/<date>-<words>.mdx. The same file name in another language's
// folder is its translation. Read while the site is built ("use cache"), so /changelog is
// prerendered.

export type ChangelogEntry = EntryDetails & { slug: string; date: string; locale: Locale };

type EntryModule = { default: MDXContent; entry?: unknown };

/** The entry's compiled module: its text (`default`) and details (`entry`). */
export function importEntry(locale: Locale, slug: string): Promise<EntryModule> {
  return import(`@/content/changelog/${locale}/${slug}.mdx`);
}

async function readEntry(locale: Locale, slug: string): Promise<ChangelogEntry> {
  const file = entryFile("changelog", locale, slug);
  const date = entryDate(slug);
  if (!date) {
    throw new Error(`${file}: a changelog entry's file name starts with its date, YYYY-MM-DD-...`);
  }
  const details = parseEntryDetails((await importEntry(locale, slug)).entry, file);
  return { ...details, slug, date, locale };
}

/** A language's entries, newest first; drafts only in development. */
export async function getEntries(locale: Locale): Promise<ChangelogEntry[]> {
  "use cache";
  const entries = await Promise.all(
    entrySlugs("changelog", locale).map((slug) => readEntry(locale, slug)),
  );
  return newestFirst(entries.filter((entry) => !entry.draft || showsDrafts()));
}

/** The newest published entry's date in any language, or undefined without one. */
export async function latestEntryDate(): Promise<string | undefined> {
  "use cache";
  const entries = await Promise.all(routing.locales.map((locale) => getEntries(locale)));
  return newestFirst(entries.flat().filter((entry) => !entry.draft))[0]?.date;
}
