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
can add origins only when they're used, as Stripe's does (`src/lib/billing/stripe/csp.ts`) and bot
protection's (Turnstile, `src/lib/auth/captcha/csp.ts`).

The end-to-end tests fail on anything the policy blocks (`e2e/support/fixtures.ts`), so a missing
entry shows up there first.

### What it blocks, reported

Browsers send what the policy blocks to `/api/csp-report`, which reports it as a warning through
error reporting ([monitoring.md](monitoring.md)), with the page and what was blocked (without its
query string). Reports for other sites' pages and from browser extensions are ignored. With
`ERROR_REPORTING=console` they're in the server's log.

## Security scans

`.github/workflows/security.yml` runs two scans on every pull request and push to `main`, each
from a pinned image, with no account or key:

- **Secrets (gitleaks):** every commit in the history, so a key removed later still fails the
  check. If one is found, revoke it at its provider first; deleting it from the code doesn't
  take it back out of the history.
- **Code (Semgrep):** its rule packs for TypeScript, React, Next.js, the OWASP Top 10 and secrets.
  Tests aren't scanned (`.semgrepignore`): they hold made-up tokens on purpose. To accept a
  finding that's safe, put `// nosemgrep: <rule-id>` on the line above it, with the reason, as
  the blog's structured data does.

Started by hand with a URL (Actions > Security > Run workflow), it also runs **OWASP ZAP's
baseline scan** against that running site, such as staging before a release: a minute of
crawling and passive checks of what any visitor can reach, nothing submitted. Rules in
`.zap/rules.tsv` set to FAIL fail the job (headers and cookie flags the app always sets); the rest
are warnings in the attached report.

Locally, the same commands run from Docker:

```bash
docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:v8.30.1 git /repo --redact
docker run --rm -v "$PWD:/src" -w /src semgrep/semgrep:1.185.0 semgrep scan --metrics off   --config p/typescript --config p/react --config p/nextjs --config p/owasp-top-ten --config p/secrets
docker run --rm ghcr.io/zaproxy/zaproxy:2.17.0 zap-baseline.py -t https://staging.example.com
```

**An AI penetration test** (optional, before a major release): [Strix](https://github.com/usestrix/strix)
runs AI agents that attack a running site the way a person would, which can find logic flaws the
scanners can't (one organization reaching another's data, a permission skipped). It needs an API
key for a language model and costs its tokens on every run, and its findings need checking by a
person, so it isn't in CI. Point it at staging with test accounts, never at production, and add
what it confirms to the bug register with a regression test.

Dependencies are covered separately: `pnpm audit --prod` and pnpm's supply-chain settings in
`pnpm-workspace.yaml` (a 7-day minimum release age, no provenance downgrades, registry-only
sub-dependencies), and Dependabot, which keeps the commit-pinned GitHub Actions current
(`.github/dependabot.yml`).

## Container hardening

In `docker-compose.yml` the app and the worker run with a **read-only filesystem**, **no Linux
capabilities** (`cap_drop: [ALL]`), **no way to gain privileges** (`no-new-privileges`) and a cap
on processes (`pids_limit`), as an unprivileged user. A process that got into the app can't write
to the image, install anything in it, or fork without limit. What Next.js must write goes to
memory-backed folders (`tmpfs`: `/tmp`, `/app/.next/cache` and `/app/.next/server/route-cache`,
where it keeps a page it has just revalidated); emails have their own volume. The `migrate`
service drops capabilities too. The database container is left as the image ships it, since its
entrypoint needs them. `docker-compose.coolify.yml` gives the app the same settings.

These settings were checked by running the image with exactly these flags, requesting every page
in the sitemap, and starting the worker. A feature that makes the app write somewhere new (local
file storage, say) fails with "Read-only file system": give that folder a volume (data that must
last) or a `tmpfs` (scratch space) in `docker-compose.yml` (and `docker-compose.coolify.yml` if
you deploy with Coolify), don't remove `read_only`.

## Not included

Subresource Integrity (experimental in Next.js), Trusted Types, nonces, and a web application
firewall. A product that needs a policy without `'unsafe-inline'` can switch `src/proxy.ts` to
the nonce-based policy in Next.js's Content Security Policy guide, accepting that every page then
renders per request.
