import { routing, type Locale } from "./routing";

/**
 * A path in the given language, the way `getPathname()` from ./navigation builds it, for code
 * that runs outside a page: background jobs start from instrumentation and the worker, where
 * next-intl's navigation helpers can't be imported. With `localePrefix: "as-needed"` the default
 * language has no prefix. src/i18n/__tests__/paths.test.ts keeps the two in step.
 */
export function localizedPath(href: string, locale: Locale): string {
  if (locale === routing.defaultLocale) return href;
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}
