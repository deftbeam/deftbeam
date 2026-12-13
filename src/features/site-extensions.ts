import "server-only";

import type { ComponentType } from "react";

import { AnalyticsPageViews } from "@/features/analytics/components/analytics-page-views";
import { blogLink, blogSitemap } from "@/features/blog/site";
import { changelogLink, changelogSitemap } from "@/features/changelog/site";
import type { Locale } from "@/i18n/routing";

// What features add to every page and to the public site: the root layout, the marketing header
// and footer, and the sitemap. Each list is shown or run in order. Signed-in pages' lists are in
// src/features/extensions.ts.
//
// Keep this file's imports to what public pages render: every Client Component reachable from a
// file a layout imports is sent to the browser with that layout, whether it renders or not. When
// the root layout read extensions.ts, every page downloaded the signed-in pages' slot components.

/**
 * On every page, public and signed in, at the end of the body inside Suspense: for things that
 * show nothing, like counting page views. Nothing here may read the session at the top level, or
 * marketing pages stop being prerendered.
 */
export const everyPage: ComponentType[] = [AnalyticsPageViews];

/** Links in the marketing site's header and footer, after Pricing (the label translated). */
export const marketingLinks: (() => Promise<{ href: string; label: string }>)[] = [blogLink];

/** Links in the marketing site's footer only, after the ones above. */
export const footerLinks: (() => Promise<{ href: string; label: string }>)[] = [changelogLink];

/** A public page for sitemap.xml, in the languages it exists in. */
export type SitemapPage = { path: string; locales: readonly Locale[]; lastModified?: string };

/** Public pages beyond the fixed ones in src/app/sitemap.ts, such as blog posts. */
export const sitemapPages: (() => Promise<SitemapPage[]>)[] = [blogSitemap, changelogSitemap];
