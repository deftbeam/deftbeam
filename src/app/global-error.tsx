"use client";

import { digestOf, useReportedError } from "@/components/error-panel";
import { theme } from "@/config/theme";
import en from "@/i18n/messages/en/errors.json";
import zh from "@/i18n/messages/zh/errors.json";
import { LANGUAGE_TAGS, type Locale } from "@/i18n/routing";

import "./globals.css";

// Shown when the root layout itself fails, so nothing from it is available: no language, theme
// or translations. It says the same thing in every language, from the small errors message
// files (add a language's file here when you add the language).
const MESSAGES: Record<Locale, typeof en.errorPage> = { en: en.errorPage, zh: zh.errorPage };

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useReportedError(error);
  const digest = digestOf(error);
  const locales = Object.keys(MESSAGES) as Locale[];
  return (
    <html lang={LANGUAGE_TAGS.en} data-palette={theme.palette} data-radius={theme.radius}>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground antialiased">
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
          {locales.map((locale) => (
            <section key={locale} lang={LANGUAGE_TAGS[locale]} className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold">{MESSAGES[locale].title}</h1>
              <p className="max-w-sm text-muted-foreground">{MESSAGES[locale].body}</p>
            </section>
          ))}
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => retry()}
              className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              {locales.map((locale) => MESSAGES[locale].retry).join(" · ")}
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose: the root layout failed, so nothing of it should come along */}
            <a
              href="/"
              className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium"
            >
              {locales.map((locale) => MESSAGES[locale].home).join(" · ")}
            </a>
          </div>
          {digest && (
            <p className="font-mono text-xs text-muted-foreground">
              {MESSAGES.en.reference.replace("{digest}", digest)}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
