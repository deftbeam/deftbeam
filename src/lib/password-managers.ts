/**
 * Attributes that keep password managers' menus off a field that isn't about the person typing
 * (a colleague's email, a search): the extensions ignore `autoComplete="off"`, and theirs covers
 * the page with "Unlock your vault". In order: Bitwarden, 1Password, LastPass, Dashlane.
 */
export const NOT_FOR_PASSWORD_MANAGERS = {
  "data-bwignore": "true",
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-form-type": "other",
} as const;
