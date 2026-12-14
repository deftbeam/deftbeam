import type { MetadataRoute } from "next";

import { sitemapPages, type SitemapPage } from "@/features/site-extensions";
import { isPlaceholderLegalPage } from "@/features/marketing/legal";
import { getPathname } from "@/i18n/navigation";
import { LANGUAGE_TAGS, routing, type Locale } from "@/i18n/routing";
import { env } from "@/lib/env";

// Public pages that belong in search results, each in the languages it exists in, with links to
// its translations. Fixed pages are here; features add theirs (blog posts, ...) through
// `sitemapPages`. Not sign-in or sign-up (forms, marked noindex), nor a legal page that still
// shows the template text (PLACEHOLDER_LEGAL_PAGES).
const PUBLIC_PATHS = ["/", "/pricing", "/terms", "/privacy"];
// The public demo's pages exist only when DEMO_MODE is on.
const DEMO_PATHS = ["/demo", "/demo/emails"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (href: string, locale: Locale) =>
    new URL(getPathname({ href, locale }), env.NEXT_PUBLIC_APP_URL).toString();
  const fixed: SitemapPage[] = (env.DEMO_MODE ? [...PUBLIC_PATHS, ...DEMO_PATHS] : PUBLIC_PATHS)
    .filter((path) => !isPlaceholderLegalPage(path))
    .map((path) => ({ path, locales: routing.locales }));
  const added = (await Promise.all(sitemapPages.map((pages) => pages()))).flat();

  return [...fixed, ...added].flatMap(({ path, locales, lastModified }) =>
    locales.map((locale) => ({
      url: url(path, locale),
      ...(lastModified && { lastModified }),
      changeFrequency:
        path === "/" || path === "/pricing" ? ("weekly" as const) : ("yearly" as const),
      priority: path === "/" ? 1 : 0.5,
      alternates: {
        languages: Object.fromEntries(
          locales.map((other) => [LANGUAGE_TAGS[other], url(path, other)]),
        ),
      },
    })),
  );
}
