import type { CspSource } from "../../security/csp";

// Bot protection's part of the Content Security Policy: Turnstile's script, and the frame it runs
// its check in (Cloudflare's "Content Security Policy" reference).
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

export const captchaCsp: CspSource = (env) =>
  env.CAPTCHA_PROVIDER === "turnstile"
    ? { "script-src": [TURNSTILE_ORIGIN], "frame-src": [TURNSTILE_ORIGIN] }
    : {};
