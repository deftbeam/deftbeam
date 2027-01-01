"use client";

import { useLocale } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import type { CaptchaWidget } from "@/lib/auth/captcha/captcha";

// The bot check on the sign-up, sign-in and password reset forms (CAPTCHA_PROVIDER,
// docs/auth.md). Cloudflare Turnstile decides in the background whether the browser looks like a
// person's; it shows its widget only when it needs someone to tick it. Each request the server
// checks (src/lib/auth/captcha/captcha.ts) carries a fresh token in a header, since a token works once.

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// Better Auth's captcha plugin reads the token from this header.
const TOKEN_HEADER = "x-captcha-response";
// How long a submit waits for a token: Turnstile usually has one within a second or two, or is
// showing its widget to be ticked. Without one the server refuses, with a message to try again.
const TOKEN_WAIT_MS = 15_000;

type Turnstile = {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;

// Loaded only by the forms that show the widget, so other pages never download it.
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject());
    script.onerror = () => {
      loading = undefined; // the next form tries again
      reject();
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The bot check for a form: `element` goes in the form, after its field group, `fetchOptions()`
 * gives what the auth client's call sends (waiting for a token if there isn't one yet) and
 * `done()` follows each call. With bot protection off they do nothing.
 */
export function useCaptcha(widget: CaptchaWidget | null) {
  const locale = useLocale();
  const { resolvedTheme } = useTheme();
  // Whether Turnstile is showing its widget, to be ticked; it's hidden (and 0 pixels tall) until.
  const [shown, setShown] = useState(false);
  // State, not a ref: a form that goes away and comes back ("Start over") needs a new widget.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiting = useRef<((token: string | null) => void)[]>([]);
  const siteKey = widget?.siteKey;

  useEffect(() => {
    if (!siteKey || !container) return;
    const settle = (value: string | null) => {
      token.current = value;
      for (const resolve of waiting.current.splice(0)) resolve(value);
    };
    let removed = false;
    loadTurnstile()
      .then((turnstile) => {
        if (removed) return;
        widgetId.current = turnstile.render(container, {
          sitekey: siteKey,
          appearance: "interaction-only",
          size: "flexible",
          theme: resolvedTheme === "dark" ? "dark" : "light",
          // Turnstile knows "en" and "zh" (and falls back to English for a language it doesn't).
          language: locale,
          // The form reads the token from the callback, so no hidden field is added to it.
          "response-field": false,
          "before-interactive-callback": () => setShown(true),
          callback: (value: string) => settle(value),
          // Turnstile fetches a new token itself; until then a submit waits for it.
          "expired-callback": () => (token.current = null),
          // A failed check (or no network): submits go without a token, and the server's
          // refusal tells the person to try again. Handling it keeps Turnstile from throwing.
          "error-callback": () => settle(null),
        });
      })
      .catch(() => settle(null));
    return () => {
      removed = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
      token.current = null;
      setShown(false);
    };
  }, [siteKey, container, locale, resolvedTheme]);

  async function fetchOptions(): Promise<{ headers?: Record<string, string> }> {
    if (!siteKey) return {};
    const value =
      token.current ??
      (await new Promise<string | null>((resolve) => {
        waiting.current.push(resolve);
        setTimeout(() => resolve(null), TOKEN_WAIT_MS);
      }));
    return value ? { headers: { [TOKEN_HEADER]: value } } : {};
  }

  function done() {
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }

  // Outside the form's field group, whose gap would otherwise leave room for the hidden widget.
  const element = siteKey ? (
    <div ref={setContainer} className={shown ? "mt-5" : undefined} />
  ) : null;

  return { element, fetchOptions, done };
}
