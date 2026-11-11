// Security headers on every response, set in next.config.ts (docs/security.md). The Content
// Security Policy depends on the running app's settings, so src/proxy.ts sets it on pages.

export function securityHeaders({ production }: { production: boolean }) {
  return [
    // Don't guess a file's type from its content: a text file is never run as a script.
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Other sites get the origin only, never the path or query (which may hold a token).
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Features no page uses, turned off for the page and anything it embeds.
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
    },
    // No other site may show these pages in a frame (clickjacking). The CSP's frame-ancestors says
    // the same to newer browsers.
    { key: "X-Frame-Options", value: "DENY" },
    // HTTPS only for a year, subdomains included. Browsers ignore it over http://localhost.
    ...(production
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
      : []),
  ];
}
