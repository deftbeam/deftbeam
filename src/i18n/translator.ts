import { createTranslator } from "next-intl";

import { loadMessages } from "./messages";
import type { Locale } from "./routing";

/**
 * Translations for code that runs outside a page render, like emails sent after the response or
 * from a webhook, where next-intl's request-based helpers have no request to read the language
 * from. The caller decides the language (usually a user's saved one).
 */
export async function getTranslator(locale: Locale) {
  return createTranslator({ locale, messages: await loadMessages(locale) });
}

export type Translator = Awaited<ReturnType<typeof getTranslator>>;
