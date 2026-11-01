import type { MetadataRoute } from "next";

import { getPathname } from "@/i18n/navigation";
import { LANGUAGE_TAGS, routing } from "@/i18n/routing";
import { env } from "@/lib/env";

// Public pages only, each in every language with links to its translations. Add new marketing
// pages (blog posts, docs, ...) here.
const PUBLIC_PATHS = ["/", "/pricing", "/sign-up", "/terms", "/privacy"];
// The public demo's pages exist only when DEMO_MODE is on.
const DEMO_PATHS = ["/demo", "/demo/emails"];

export default function sitemap(): MetadataRoute.Sitemap {
  const url = (href: string, locale: string) =>
    new URL(getPathname({ href, locale }), env.NEXT_PUBLIC_APP_URL).toString();
  const paths = env.DEMO_MODE ? [...PUBLIC_PATHS, ...DEMO_PATHS] : PUBLIC_PATHS;

  return paths.flatMap((path) =>
    routing.locales.map((locale) => ({
      url: url(path, locale),
      changeFrequency:
        path === "/" || path === "/pricing" ? ("weekly" as const) : ("yearly" as const),
      priority: path === "/" ? 1 : 0.5,
      alternates: {
        languages: Object.fromEntries(
          routing.locales.map((other) => [LANGUAGE_TAGS[other], url(path, other)]),
        ),
      },
    })),
  );
}
