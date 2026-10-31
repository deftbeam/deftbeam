"use client";

import { LanguageSwitcher } from "@/components/language-switcher";
import { authClient } from "@/lib/auth/client";

/**
 * The language switcher for signed-in pages: it also saves the choice on the account, so emails
 * (sent without a browser to ask) arrive in the same language.
 */
export function AccountLanguageSwitcher() {
  return (
    <LanguageSwitcher
      onChange={(locale) => {
        authClient.updateUser({ locale }).catch(() => {
          // The page has already switched; the saved language catches up on the next change.
        });
      }}
    />
  );
}
