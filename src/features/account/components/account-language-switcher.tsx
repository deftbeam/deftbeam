"use client";

import { useTranslations } from "next-intl";

import { LanguageRadioItems, LanguageSwitcher } from "@/components/language-switcher";
import { DropdownMenuGroup, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import type { Locale } from "@/i18n/routing";
import { authClient } from "@/lib/auth/client";

// Saves the choice on the account, so emails (sent without a browser to ask) arrive in the same
// language.
function saveLocale(locale: Locale) {
  // A failure isn't shown: the page has already switched, and the saved language catches up on the
  // next change.
  void authClient.updateUser({ locale });
}

/** The language switcher for signed-in pages. */
export function AccountLanguageSwitcher() {
  return <LanguageSwitcher onChange={saveLocale} />;
}

/** The same choice as items of another menu: the account menu on phones. */
export function AccountLanguageMenuItems() {
  const t = useTranslations("common");
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{t("language")}</DropdownMenuLabel>
      <LanguageRadioItems onChange={saveLocale} />
    </DropdownMenuGroup>
  );
}
