import { captcha } from "better-auth/plugins";

import type { Env } from "../../env-schema";

// Bot protection (CAPTCHA_PROVIDER, docs/auth.md). Per-IP rate limits don't stop sign-ups or
// password guesses spread over many addresses; a check the browser must pass does. The forms get
// a token from the provider's widget and send it in a header; Better Auth's captcha plugin checks
// it with the provider before the endpoint runs, so a request without a valid one never reaches
// it. Relative imports only, so the unit test can build the plugin without Next.js.

/**
 * The endpoints the forms call that a bot would use: creating accounts, trying passwords and
 * sending emails to any address. The rest need a session or a signed link already.
 */
export const CAPTCHA_ENDPOINTS = [
  "/sign-up/email",
  "/sign-in/email",
  "/sign-in/magic-link",
  "/request-password-reset",
];

/** What the forms need to show the widget; null when bot protection is off. */
export type CaptchaWidget = { provider: "turnstile"; siteKey: string };

type CaptchaEnv = Pick<
  Env,
  "CAPTCHA_PROVIDER" | "TURNSTILE_SITE_KEY" | "TURNSTILE_SECRET_KEY" | "DEMO_MODE"
>;

/** The plugin for ./server.ts's list: one, or none when bot protection is off. */
export function captchaPlugins(env: CaptchaEnv) {
  // A public demo has no sign-up or sign-in forms: visitors get sandboxes, rate limited apart.
  if (env.DEMO_MODE || env.CAPTCHA_PROVIDER === "none") return [];
  return [
    captcha({
      provider: "cloudflare-turnstile",
      // The schema requires it with this provider.
      secretKey: env.TURNSTILE_SECRET_KEY!,
      endpoints: CAPTCHA_ENDPOINTS,
    }),
  ];
}

/** The widget the forms show, matching the plugin above. */
export function captchaWidget(env: CaptchaEnv): CaptchaWidget | null {
  if (env.DEMO_MODE || env.CAPTCHA_PROVIDER === "none") return null;
  return { provider: "turnstile", siteKey: env.TURNSTILE_SITE_KEY! };
}
