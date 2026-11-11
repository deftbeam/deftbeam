# Security headers

Every response carries the headers a customer's security review checks for
([securityheaders.com](https://securityheaders.com), Mozilla Observatory), and every page a
Content Security Policy. Nothing to set up: they're on in every environment.

## The headers

Set in `next.config.ts` from `src/lib/security/headers.ts`, on every response:

| Header                      | Value                                       | What it stops                                  |
| --------------------------- | ------------------------------------------- | ---------------------------------------------- |
| `Strict-Transport-Security` | one year, subdomains (production builds)    | A visit over plain HTTP after the first one    |
| `X-Content-Type-Options`    | `nosniff`                                   | A text file or upload run as a script          |
| `Referrer-Policy`           | `strict-origin-when-cross-origin`           | Paths and tokens in URLs reaching other sites  |
| `Permissions-Policy`        | camera, microphone, geolocation, topics off | The page or anything it embeds asking for them |
| `X-Frame-Options`           | `DENY`                                      | Other sites showing your pages in a frame      |

`Strict-Transport-Security` includes subdomains: before deploying, check that every subdomain of
your domain serves HTTPS, or remove `includeSubDomains` there.

## The Content Security Policy

Set on pages by `src/proxy.ts`, built from `src/lib/security/csp.ts` when the server starts (so a
Docker image built without its variables still gets the right one). It allows:

- scripts, styles, fonts, connections and frames from your own site only, plus the origins
  features add (below);
- images from your site and any `https:` address (sign-in providers' avatars, images in posts);
- no plugins (`object-src 'none'`), no framing by other sites (`frame-ancestors 'none'`), no
  `<base>` tag pointing elsewhere, and forms that post to your site only;
- behind HTTPS, nothing over plain HTTP (`upgrade-insecure-requests`).

Scripts and styles may be inline (`'unsafe-inline'`). Next.js writes each page's data and
React's streaming into inline scripts that differ per page; the only way to allow them one by
one is a nonce per request, which makes every page render on each request: no prerendering, no
CDN caching, slower pages. The policy still stops what an injected script usually needs: loading
code from another site and sending data to one.

Production pages don't allow `eval` either. Zod would otherwise try it once per page (to compile
validators) and set off a report each time, so `src/instrumentation-client.ts` turns that off.
In development the policy also allows `eval` (React's debugging) and the dev server's reload
socket.

### Allowing another origin

A feature that loads anything from another site (a payment provider's script, an embed, uploads
straight to a storage service) adds an entry to `cspSources` in
`src/lib/security/csp-sources.ts`, or the browser blocks it:

```ts
// src/lib/chat/csp.ts
export const chatCsp: CspSource = () => ({
  "script-src": ["https://widget.chat.example"],
  "connect-src": ["https://api.chat.example"],
  "frame-src": ["https://widget.chat.example"],
});
```

An entry gets the app's settings (`BILLING_PROVIDER`, `NODE_ENV`, `NEXT_PUBLIC_APP_URL`), so it
can add origins only when they're used, as Stripe's does (`src/lib/billing/csp.ts`) and bot
protection's (Turnstile, `src/lib/auth/csp.ts`).

The end-to-end tests fail on anything the policy blocks (`e2e/support/fixtures.ts`), so a missing
entry shows up there first.

### What it blocks, reported

Browsers send what the policy blocks to `/api/csp-report`, which reports it as a warning through
error reporting ([monitoring.md](monitoring.md)), with the page and what was blocked (without its
query string). Reports for other sites' pages and from browser extensions are ignored. With
`ERROR_REPORTING=console` they're in the server's log.

## Not included

Subresource Integrity (experimental in Next.js), Trusted Types, nonces, and a web application
firewall. A product that needs a policy without `'unsafe-inline'` can switch `src/proxy.ts` to
the nonce-based policy in Next.js's Content Security Policy guide, accepting that every page then
renders per request.
