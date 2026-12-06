---
name: add-language
description: Add an interface language (pages, emails, dates and prices) or add translated text, keeping every language's messages identical in keys, placeholders and tags. Use when asked to add a language or locale, translate the app, or add any user-visible text.
---

# Add a language or text

Every string a person sees is a message key in **every** language's folder in
`src/i18n/messages/`, and `src/i18n/__tests__/messages.test.ts` fails when languages differ in keys,
placeholders or tags. English is at plain paths, other languages under a prefix (`/zh`).

## 0. Before you start

- Read `docs/i18n.md` and `AGENTS.md` ("Languages (i18n)").
- For a new language, ask who will check the translation. Machine translation is a draft; say so
  in your report.

## Adding text

0. Look for a key that already says it: many pages already show a date or a name in a longer
   message (`projects.createdBy` already carries the creation date).
1. Add the key to `src/i18n/messages/en/<area>.json` and to the same file of every other
   language, in the same place. Keys never contain dots (next-intl reads dots as nesting).
2. Use ICU syntax: `{name}`, `{count, plural, one {# report} other {# reports}}`,
   `{role, select, ...}`, `<link>...</link>` for `t.rich`. Keep placeholders and tags identical
   across languages.
3. In code: `useTranslations()` in client components, `getTranslations()` on the server and in
   Server Actions. Zod errors are keys in the `validation` messages. Emails use the recipient's
   language (`getTranslator(localeOf(user))`). Dates and numbers go through next-intl's formatter,
   prices through `formatPrice()`. No time zone is configured (`src/i18n/request.ts`), so dates
   are in the server's; a date near midnight can show the neighboring day.
4. A new area (a new JSON file) is listed in `src/i18n/messages.ts`.

## Adding a language

Follow "Adding a language" in `docs/i18n.md`:

1. Its code in `LOCALES` in `src/i18n/locales.ts`, and its `LOCALE_NAMES` and `LANGUAGE_TAGS`
   entries in `src/i18n/routing.ts`.
2. Copy `src/i18n/messages/en/` to `src/i18n/messages/<code>/` and translate every file, keeping
   keys, `{placeholders}` and `<tags>` exactly. The tests accept an untranslated copy of English,
   so list in your report every file or group that's still English.
3. Its `errors.json` in `MESSAGES` in `src/app/global-error.tsx` (the type check fails until it's
   there).
4. Places that assume the languages the kit ships with, which no test catches:
   - the demo's language step (`src/features/demo/components/demo-try-list.tsx` switches to the
     first other language, and `demo.json` says "both languages");
   - text naming the languages: `docs/i18n.md`'s first line, `AGENTS.md`'s tech stack, your
     marketing copy;
   - providers that receive the language: Stripe Checkout and the portal (`src/lib/billing/stripe/stripe.ts`)
     and Turnstile (`src/features/auth/components/captcha.tsx`). Check each one's list of
     supported languages; an unsupported one falls back or fails.
5. Content outside messages: the blog and changelog are written per language
   (each has its own page in `docs/`). A new language starts with no posts, but its `/blog`
   and `/changelog` are still in the sitemap; write at least one entry or say so in your report.
6. Fonts: the layout loads Geist for Latin script only, so other scripts use the system font,
   chosen by the HTML `lang`. Get `LANGUAGE_TAGS` right (`ja`, `ko`, `zh-CN`).

No database change is needed: `user.locale` is plain text. The proxy, sitemap, robots, the
language switcher and emails read the list of languages and need no change.

## Done when

- `pnpm check` passes; `messages.test.ts` reports no difference between languages. It needs a
  `.env` (`pnpm dev:setup` writes one).
- `pnpm build` prerenders the public pages in the new language.
- `pnpm test:e2e e2e/i18n.spec.ts` passes, with a case for the new language (it covers `zh` only
  today): a browser in that language lands on its prefix, with the right `lang`.
- The home page, sign-in, the dashboard and an email in the outbox (`.outbox/`) were looked at in
  the new language, at phone width too: longer words break layouts.
- Report what you ran, and which translations a person still needs to check.

## Mistakes to avoid

- Text in code, even a short label or an `aria-label`: it fails review and shows English to
  everyone.
- `toLocaleString()` with a fixed locale: use the formatter.
- Links built with `next/link`: client code imports `Link` from `@/i18n/navigation` so the
  language prefix stays.
