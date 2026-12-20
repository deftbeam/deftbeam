import type { CspSource } from "../security/csp";

// Cloudflare Web Analytics' part of the Content Security Policy. Cloudflare adds its beacon to
// every page of a site with Web Analytics on; without these origins the policy blocks it, so the
// dashboard stays empty and every page logs a CSP error. Only with CLOUDFLARE_WEB_ANALYTICS=true
// (docs/analytics.md).
export const cloudflareAnalyticsCsp: CspSource = (env) =>
  env.CLOUDFLARE_WEB_ANALYTICS
    ? {
        "script-src": ["https://static.cloudflareinsights.com"],
        "connect-src": ["https://cloudflareinsights.com"],
      }
    : {};
