import type { MetadataRoute } from "next";

import { sitemapPages, type SitemapPage } from "@/features/extensions";
import { getPathname } from "@/i18n/navigation";
import { LANGUAGE_TAGS, routing } from "@/i18n/routing";
import { env } from "@/lib/env";

// Public pages only, each in the languages it exists in, with links to its translations. Fixed
// pages are here; features add theirs (blog posts, ...) through `sitemapPages`.
const PUBLIC_PATHS = ["/", "/pricing", "/sign-up", "/terms", "/privacy"];
// The public demo's pages exist only when DEMO_MODE is on.
const DEMO_PATHS = ["/demo", "/demo/emails"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (href: string, locale: string) =>
    new URL(getPathname({ href, locale }), env.NEXT_PUBLIC_APP_URL).toString();
  const fixed: SitemapPage[] = (
    env.DEMO_MODE ? [...PUBLIC_PATHS, ...DEMO_PATHS] : PUBLIC_PATHS
  ).map((path) => ({ path, locales: routing.locales }));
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
