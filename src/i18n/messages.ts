import type { Locale } from "./routing";

/**
 * The message files of each language, in src/i18n/messages/<locale>/<area>.json. `core` is the
 * kit's own text; `app` is yours, the text of your own features (`pnpm new:feature` writes there),
 * which kit updates never change, so it never conflicts when you merge one. A feature with a lot
 * of text can keep it in a file of its own and list it here. Areas may add keys to the same
 * namespaces (account, validation, shell, ...), but never the same key twice.
 */
export const MESSAGE_AREAS = [
  "core",
  "app",
  "demo",
  "blog",
  "changelog",
  "errors",
  "analytics",
] as const;

export type Messages = { [key: string]: string | Messages };

/**
 * The shape of every language's messages, from the English files of the areas above (list each
 * one here too). Code that names keys directly, like emails, is type-checked against it.
 */
export type AppMessages = typeof import("./messages/en/core.json") &
  typeof import("./messages/en/app.json") &
  typeof import("./messages/en/demo.json") &
  typeof import("./messages/en/blog.json") &
  typeof import("./messages/en/changelog.json") &
  typeof import("./messages/en/errors.json") &
  typeof import("./messages/en/analytics.json");

/** Merges message areas into one tree; a key defined twice is an error. */
export function mergeMessages(areas: Messages[], path = ""): Messages {
  const merged: Messages = {};
  for (const area of areas) {
    for (const [key, value] of Object.entries(area)) {
      const at = path ? `${path}.${key}` : key;
      const existing = merged[key];
      if (existing === undefined) {
        merged[key] = value;
      } else if (typeof existing === "object" && typeof value === "object") {
        merged[key] = mergeMessages([existing, value], at);
      } else {
        throw new Error(`The message "${at}" is defined in more than one area`);
      }
    }
  }
  return merged;
}

/** Every message of a language. */
export async function loadMessages(locale: Locale): Promise<AppMessages> {
  const areas = await Promise.all(
    MESSAGE_AREAS.map(
      async (area) => (await import(`./messages/${locale}/${area}.json`)).default as Messages,
    ),
  );
  // The test in ./__tests__/messages.test.ts checks that every language has exactly these keys.
  return mergeMessages(areas) as AppMessages;
}
