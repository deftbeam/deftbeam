import type { MetadataRoute } from "next";

import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

// Keep crawlers on the public pages, in every language. Signed-in pages also send `noindex`
// (see the (app) and (setup) layouts), because robots.txt alone doesn't stop a linked URL from
// being indexed.
export default function robots(): MetadataRoute.Robots {
  const prefixes = [
    "",
    ...routing.locales.filter((l) => l !== routing.defaultLocale).map((l) => `/${l}`),
  ];
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        ...prefixes.flatMap((prefix) => SIGNED_IN_ROUTES.map((route) => `${prefix}/${route}`)),
      ],
    },
    sitemap: new URL("/sitemap.xml", env.NEXT_PUBLIC_APP_URL).toString(),
  };
}
