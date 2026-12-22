---
name: launch-check
description: Pre-launch production readiness check before deploying your app to real users - verifies branding and legal pages are no longer template placeholders, runs `pnpm dev:doctor --production`, checks billing, email, auth, CSP and database configuration, verifies `pnpm check` and `pnpm build` pass, and produces a live-provider smoke checklist. Use before deploying to production, launching publicly, or when asked for a launch check.
---

# Pre-launch readiness check (`launch-check`)

Run this before deploying your product to real users. It checks what tests against local
stand-ins (`BILLING_PROVIDER=local`, `EMAIL_TRANSPORT=outbox`) cannot catch: leftover template
branding, placeholder legal pages, missing production environment settings, security headers, and
live third-party setup.

Read-only by default: report blockers and warnings first, and wait for confirmation before editing
files or changing configuration. Never print secret values and never edit `.env`.

## Checklist

### 1. Branding, copy, and legal pages

1. Inspect `src/config/site.ts`, `src/config/theme.ts`, and `src/config/plans.ts`:
   - Confirm `site.name`, `site.company`, and `site.supportEmail` are set to your real product
     and support address (not `example.com` or the starter's default).
   - Confirm `src/config/plans.ts` holds your real prices, limits, and `CURRENCY`.
   - Confirm `BRAND_MARK` in `src/components/brand-mark.tsx` draws your logo, not the starter's two
     folded wings (open `/icon.svg` and look at the header): no test catches it.
2. Check `src/features/marketing/legal.ts`:
   - Verify `PLACEHOLDER_LEGAL_PAGES` is empty (`[]`) so `/terms` and `/privacy` are published,
     indexed, and included in `/sitemap.xml` with no template banner.
   - Check the legal copy under `marketing.legal` in every language file under `src/i18n/messages/`
     for any remaining `[...]` placeholder text.
3. Check the landing page copy (`marketing.home` in `src/i18n/messages/`) and published blog posts
   (draft posts with `draft: true` are hidden in production builds).

### 2. Production environment & doctor checks

1. Run `pnpm dev:doctor --production` (if testing against production env vars) or inspect the
   production variable checklist in `docs/deployment.md` and `src/lib/env/schema.ts`:
   - `NEXT_PUBLIC_APP_URL` is your real `https://` origin (never `localhost`).
   - `BETTER_AUTH_SECRET` is a strong generated secret (at least 32 characters).
   - `BILLING_PROVIDER` is not `local` (`src/lib/env/schema.ts` refuses `local` off localhost);
     verify prices with `pnpm billing:setup` (`docs/billing.md`).
   - `EMAIL_TRANSPORT` is `smtp` or `resend` (not `outbox`), and `EMAIL_FROM` uses your real
     verified domain (not `example.com` or `onboarding@resend.dev`; see `docs/email.md`).
   - `JOBS_RUNNER` matches your host (`cron` with `CRON_SECRET` on serverless; `app` or `worker`
     on Docker).
   - `DEMO_MODE` is `false` (or unset) on a real product deployment.
2. Check `src/lib/security/csp-sources.ts` and `docs/security.md`: every third-party script,
   frame, or fetch origin your pages load is explicitly allowed.

### 3. Build, quality, and dependency gates

Run sequentially (one heavy command at a time):

1. `pnpm check` (typecheck, lint, format check, unit tests).
2. `pnpm build` (confirm marketing pages prerender statically and zero build errors occur).
3. `pnpm audit --prod` and `pnpm licenses list --prod` (verify no unpatched high/critical
   advisories and all production licenses are compatible).
4. Run targeted or full Playwright E2E (`pnpm test:e2e`) when database and build are available;
   note explicitly if E2E was skipped.

### 4. Live external-provider smoke checklist (for the owner)

Local tests use stand-ins, so always end with this concise live checklist:

- [ ] **Auth & OAuth:** Sign up, verify email via real inbox, sign in with Google/GitHub
      (callback URLs match `<NEXT_PUBLIC_APP_URL>/api/auth/callback/<provider>`).
- [ ] **Email:** Run `pnpm email:test <your-address>` and confirm SPF/DKIM pass (no spam folder).
- [ ] **Billing:** Complete one live/sandbox checkout, confirm webhook returns `200` and unlocks
      the plan, test plan switching and cancellation, and confirm Customer Portal opens.
- [ ] **Migrations & health:** `pnpm db:migrate:deploy` runs cleanly and `/api/health` returns `200`.
- [ ] **SEO & legal:** `/robots.txt`, `/sitemap.xml`, `/terms`, and `/privacy` return `200` with
      your real domain in canonical URLs.

## Output format

1. **Verdict:** `READY` or `BLOCKED (N blockers)`.
2. **Blockers (must fix before launch)** and **Warnings (should check before launch)** with exact
   `file:line` or command output.
3. **Gate results** (exact pass/fail output; clearly list anything not run).
4. **Live smoke checklist** (above, tailored to the providers configured in this project).
