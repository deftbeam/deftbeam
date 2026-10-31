import { hasLocale } from "next-intl";

import { routing, type Locale } from "./routing";

/** A supported language, or the default for anything else (a missing or outdated value). */
export function supportedLocale(value: unknown): Locale {
  return typeof value === "string" && hasLocale(routing.locales, value)
    ? value
    : routing.defaultLocale;
}

/**
 * The language a request was made in, for code that doesn't render a page (Better Auth's
 * endpoints): the cookie next-intl sets when someone picks a language, otherwise the browser's
 * preferred languages (the same signals the proxy uses).
 */
export function localeFromHeaders(headers: Headers | null | undefined): Locale {
  const cookie = headers?.get("cookie")?.match(/(?:^|;\s*)NEXT_LOCALE=([^;]+)/)?.[1];
  if (cookie && hasLocale(routing.locales, cookie)) return cookie;

  const preferred = (headers?.get("accept-language") ?? "")
    .split(",")
    .map((entry) => {
      const [tag = "", quality] = entry.trim().split(";q=");
      return { language: tag.split("-")[0].toLowerCase(), weight: quality ? Number(quality) : 1 };
    })
    .filter((entry) => entry.language && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  return supportedLocale(
    preferred.find((entry) => hasLocale(routing.locales, entry.language))?.language,
  );
}

/** A user's saved language (the `locale` field on users), or the default when it's unset. */
export function localeOf(user: object): Locale {
  return supportedLocale("locale" in user ? user.locale : undefined);
}
