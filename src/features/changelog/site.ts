import "server-only";

import { getTranslations } from "next-intl/server";

import type { SitemapPage } from "@/features/site-extensions";
import { routing } from "@/i18n/routing";

import { latestEntryDate } from "./entries";

// What the changelog adds to the marketing site (listed in src/features/site-extensions.ts).

/** "Changelog" in the footer. */
export async function changelogLink() {
  const t = await getTranslations("changelog");
  return { href: "/changelog", label: t("nav") };
}

/** /changelog in every language, last changed with its newest entry. */
export async function changelogSitemap(): Promise<SitemapPage[]> {
  return [{ path: "/changelog", locales: routing.locales, lastModified: await latestEntryDate() }];
}
