import type { Metadata } from "next";

import { site } from "@/config/site";
import { supportedLocale } from "@/i18n/locale";
import { localizedPath } from "@/i18n/paths";
import { LANGUAGE_TAGS, routing, type Locale } from "@/i18n/routing";

/** The share image every page uses unless it sets its own (src/app/opengraph-image.tsx). */
export const SHARE_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: site.name };

/**
 * Metadata for a public page: its canonical address, its other languages, and share tags (Open
 * Graph, X) made from its own title and description. Without these, every shared link shows the
 * site's defaults from the root layout, and addresses with a query string (`?utm_source=...`)
 * count as pages of their own. Relative URLs resolve against `metadataBase` (the app's address).
 *
 * `path` is the page's address without the language prefix ("/pricing"); `locales` the
 * languages it exists in. `index: false` keeps a page out of search results (and its caller out
 * of the sitemap); `openGraph` adds or replaces Open Graph fields, such as an article's date.
 */
export function pageMetadata({
  path,
  locale,
  title,
  description,
  locales = routing.locales,
  index = true,
  openGraph,
}: {
  path: string;
  /** The page's language, as `getLocale()` or the route's params give it. */
  locale: string;
  title: string | { absolute: string };
  description: string;
  locales?: readonly Locale[];
  index?: boolean;
  openGraph?: Metadata["openGraph"];
}): Metadata {
  const language = supportedLocale(locale);
  const url = localizedPath(path, language);
  const shareTitle = typeof title === "string" ? `${title} | ${site.name}` : title.absolute;
  const images = [SHARE_IMAGE];
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        ...Object.fromEntries(
          locales.map((other) => [LANGUAGE_TAGS[other], localizedPath(path, other)]),
        ),
        ...(locales.includes(routing.defaultLocale) && {
          "x-default": localizedPath(path, routing.defaultLocale),
        }),
      },
    },
    openGraph: {
      type: "website",
      siteName: site.name,
      title: shareTitle,
      description,
      url,
      locale: LANGUAGE_TAGS[language].replace("-", "_"),
      images,
      ...openGraph,
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: images.map((image) => image.url),
    },
    ...(!index && { robots: { index: false, follow: true } }),
  };
}

/** For pages that never belong in search results (sign-in, sign-up, password forms). */
export const NOT_INDEXED: Metadata["robots"] = { index: false, follow: true };
