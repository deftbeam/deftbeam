import type { AppMessages } from "./messages";
import type { Locale } from "./routing";

// Gives next-intl the shape of the messages and the list of languages, so `t("projects.title")`
// and `getTranslations("projects")` are type-checked: a key or namespace that isn't in the
// English files fails `pnpm typecheck` instead of showing the raw key on a page.
declare module "next-intl" {
  interface AppConfig {
    Messages: AppMessages;
    Locale: Locale;
  }
}
