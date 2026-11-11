// The bot check's tests (e2e/captcha.spec.ts) run against two more servers from the same build,
// with Turnstile on and Cloudflare's published test keys
// (developers.cloudflare.com/turnstile/troubleshooting/testing): an invisible widget that always
// hands out a test token, and a secret that always accepts it or one that always refuses it.
// playwright.config.ts starts them after the main server, which builds first. They need to reach
// challenges.cloudflare.com, like the browser does.

const port = Number(process.env.PORT ?? 3000);

const SITE_KEY_INVISIBLE_PASSES = "1x00000000000000000000BB";

export const CAPTCHA_SERVERS = {
  passes: { port: port + 1, secret: "1x0000000000000000000000000000000AA" },
  fails: { port: port + 2, secret: "2x0000000000000000000000000000000AA" },
} as const;

export type CaptchaServer = keyof typeof CAPTCHA_SERVERS;

/** The token Turnstile's test site keys hand out. */
export const TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

export const captchaUrl = (server: CaptchaServer) =>
  `http://localhost:${CAPTCHA_SERVERS[server].port}`;

/** What such a server sets on top of the main server's environment. */
export function captchaServerEnv(server: CaptchaServer) {
  return {
    NEXT_PUBLIC_APP_URL: captchaUrl(server),
    CAPTCHA_PROVIDER: "turnstile",
    TURNSTILE_SITE_KEY: SITE_KEY_INVISIBLE_PASSES,
    TURNSTILE_SECRET_KEY: CAPTCHA_SERVERS[server].secret,
    // The main server runs the background jobs; three runners would take each other's.
    JOBS_RUNNER: "worker",
  };
}
