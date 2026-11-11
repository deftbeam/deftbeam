import type { MDXComponents } from "mdx/types";

import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";

/**
 * The elements an entry's MDX renders with: links within the site keep the entry's language
 * prefix (/zh/...). Built from `locale` rather than with the i18n Link, which reads the request
 * and so can't render inside the cached components entries are compiled in.
 */
export function entryComponents(locale: Locale): MDXComponents {
  return {
    a: ({ href = "", ...props }) => (
      <a href={href.startsWith("/") ? localizedPath(href, locale) : href} {...props} />
    ),
  };
}
