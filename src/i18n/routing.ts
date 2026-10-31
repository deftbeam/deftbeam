import { defineRouting } from "next-intl/routing";

// The app's languages. English keeps today's addresses (/pricing); the others live under their
// prefix (/zh/pricing). A first visit follows the browser's language, and a cookie remembers a
// language the user picks. To add a language, add it here and a matching messages/<code>.json
// (docs/i18n.md).
export const routing = defineRouting({
  locales: ["en", "zh"],
  defaultLocale: "en",
  localePrefix: "as-needed",
});

export type Locale = (typeof routing.locales)[number];

/** Names shown in the language switcher, each in its own language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", zh: "简体中文" };

/** The value for <html lang> and other places that want a full language tag. */
export const LANGUAGE_TAGS: Record<Locale, string> = { en: "en", zh: "zh-CN" };
