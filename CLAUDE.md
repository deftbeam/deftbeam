# CLAUDE.md

Standing rules for coding sessions in this repository. Setup, scripts and how-tos are in
[`README.md`](README.md); each area has a page in [`docs/`](docs/).

## What this repo is

A multi-tenant SaaS application built on the Kitewell starter kit: Next.js with sign-in,
organizations (teams), subscription billing, transactional email, a dashboard and a marketing
site. Product features live in `src/features/`, and `src/features/projects` is the reference
feature that new ones copy.

## Domain model

The business concepts every feature is built from, and where each one lives:

- **User**: a person who signs in (Better Auth's `user`). Owns only personal things: profile,
  language, password and sessions.
- **Organization** (tenant): the unit of data, billing and permissions. Every product record has
  an `organizationId`. A user can belong to several and works in one at a time: the session's
  active organization, returned by `requireOrg()`.
- **Member**: a user in an organization, with a role: owner > admin > member
  (`lib/auth/roles.ts`). Invitations become members when accepted; pending ones count toward the
  member limit.
- **Plan and subscription**: one subscription per organization, mirrored in `billing_account` by
  the webhook only. Its status gives the effective plan, whose `Limits` (members, projects,
  storageMb) are checked with `can()` (`lib/billing/plans.ts`). The plan model also supports
  per-member pricing and a free trial once per organization; the default plans use neither.
- **Feature records**: product data such as `project`, owned by an organization.
- **Jobs**: background work that must not be lost or block a request: email retries and a daily
  cleanup (`lib/jobs/registry.ts`).

A request passes through: the proxy (redirects only) → the layout's guard (`requireUser()` or
`requireOrg()`) → the page → the feature's query or action, which checks the session again and
filters by `organization.id`.

## User journeys

Who can reach a page, and where each way in leads for them. Every page, link and button is
decided for each of these visitors, not only for the one the feature was written for:

- **Signed out**: a visitor, or someone whose session ended.
- **Signed in, no organization**: just signed up, or left their last one (`/organizations/new`).
- **Member** of the active organization.
- **Admin or owner** of it: changes settings, invites and buys; members see the same pages
  without those controls (`lib/auth/roles.ts`).

| Way in                                       | Signed out                              | Signed in                                               |
| -------------------------------------------- | --------------------------------------- | ------------------------------------------------------- |
| "Get started" (home page, header)            | `/sign-up`                              | `/dashboard` (the header shows "Dashboard")             |
| Pricing card of a paid plan                  | `/sign-up`                              | `/settings/billing` (owners and admins buy there)       |
| Pricing card of the free plan                | `/sign-up`                              | `/dashboard`                                            |
| `/sign-in`, `/sign-up` (typed or bookmarked) | the form                                | `callbackUrl`, else `/dashboard`                        |
| A signed-in page (`SIGNED_IN_ROUTES`)        | `/sign-in?callbackUrl=...` (proxy)      | the page; without an organization, `/organizations/new` |
| Invitation link                              | sign-in or sign-up, then back to it     | the invitation                                          |
| "Blog" (header, footer), a post's address    | `/blog`, the post                       | the same (the header shows "Dashboard")                 |
| A page only admins may open, as a member     | (sign-in)                               | 404, and no link to it                                  |
| "Try the live demo" (`DEMO_MODE` only)       | `/demo`, then a new sandbox's dashboard | the same: a fresh sandbox replaces the session          |
| Demo inbox, "Open as" on an invitation       | (sign-in)                               | signed in as the invitee, on the invitation             |

In a public demo (`DEMO_MODE`, `docs/demo.md`) "Get started" and plan cards lead signed-out
visitors to `/demo`, and `/sign-in` and `/sign-up` offer a sandbox instead of their forms.

A new way in (a page linked from outside, an email link, a button on a public page) gets a row
here in the same change.

@AGENTS.md

The Next.js rules imported above matter: this project runs Next.js 16 with Cache Components
enabled, which differs from older Next.js in ways that are easy to get wrong from memory. Read
the bundled guide in `node_modules/next/dist/docs/` before writing routing, caching or
data-fetching code.

## Principles (apply to every decision)

1. **Simple over clever.** Readable, conventional code a mid-level developer can follow. No
   custom abstractions unless they remove real duplication.
2. **Vendor-isolated.** Only `src/lib/auth/` imports the auth library, only `src/lib/billing/`
   the payment provider, only `src/lib/email/` the email libraries, only `src/lib/jobs/` the job
   queue. Swapping one must touch one folder.
3. **Local development needs no external accounts.** Email goes to a local outbox and billing to
   a built-in test provider; keep new features working the same way.
4. **Secure by default.** Every Server Action and data query checks the session itself. The
   proxy (`src/proxy.ts`, Next.js 16's renamed middleware) is for redirects only, never the
   security boundary.
5. **Use current stable versions.** Check the latest stable release of a dependency before
   installing it; don't rely on memory for versions or APIs. When an API differs from what you
   expect, read the library's docs instead of guessing. Every new library must also meet the
   criteria under "Dependencies" below.

## Tech stack (ask before replacing any of these)

- Next.js 16 (App Router, Cache Components) + TypeScript in strict mode, on Node.js 22.12+
  (Vitest requires it)
- Tailwind CSS v4 + shadcn/ui (design tokens as CSS variables; light and dark mode)
- Auth: Better Auth (email/password, magic link, Google and GitHub sign-in, organizations)
- Database: PostgreSQL + Drizzle ORM; local Postgres via `docker compose`
- Payments: Stripe (Checkout, Customer Portal, webhooks) behind a provider interface, with a
  built-in local test provider, chosen with `BILLING_PROVIDER`
- Validation: Zod (forms, Server Actions, environment variables)
- Languages: next-intl (English and Simplified Chinese; English at plain paths, others under a
  prefix such as `/zh`)
- Email: React Email templates, sent with Nodemailer over SMTP (any provider, see "Email" below)
  or through Resend
- Background jobs: pg-boss (a queue in the same PostgreSQL database), run by the app server, a
  `pnpm jobs:work` worker or a cron route, chosen with `JOBS_RUNNER`
- Testing: Vitest (unit) + Playwright (end-to-end)
- Tooling: ESLint, Prettier with the Tailwind plugin, pnpm

## Architecture

```
src/
├─ app/
│  ├─ [locale]/           every page, under the language segment (root layout.tsx here):
│  │  ├─ (marketing)/     landing, pricing, blog, terms, privacy (public, mostly static)
│  │  ├─ (auth)/          sign-in, sign-up, reset password
│  │  ├─ (setup)/         signed in, no organization needed: create/pick one, accept invitation,
│  │  │                   /account (profile, password, account deletion)
│  │  ├─ (app)/           signed in with an active organization; layout.tsx calls requireOrg();
│  │  │                   sidebar shell, /dashboard, /projects, /settings/*
│  │  └─ billing/local/   test checkout + portal for BILLING_PROVIDER=local (404 otherwise)
│  ├─ opengraph-image.tsx, icon.svg, sitemap.ts, robots.ts   search and share metadata
│  ├─ api/billing/webhook/route.ts   the only writer of subscription state
│  ├─ api/jobs/run/route.ts          processes due jobs when JOBS_RUNNER=cron (404 otherwise)
│  ├─ api/errors/route.ts            errors the browser's error pages report (lib/monitoring)
│  └─ global-error.tsx    when the root layout fails ([locale]/error.tsx for pages)
├─ components/ui/         shadcn/ui primitives only, no business logic
├─ components/            composed components shared across features
├─ features/<name>/       product logic: actions.ts, queries.ts, components/
│                         (features/projects is the reference feature; `pnpm new:feature`
│                         copies it)
├─ features/shell/        the sidebar and settings navigation; sidebar-extensions.ts (items at the
│                         sidebar's bottom, such as "What's new")
├─ features/demo/         the public demo (DEMO_MODE, docs/demo.md): sandboxes, sample data,
│                         tour, inbox (/inbox); renders nothing unless it's on
├─ features/extensions.ts what features add to pages they don't own (UI slots, record hooks)
├─ features/marketing/    site header and footer, FAQ, legal page layout
├─ features/blog/         the blog: posts read from src/content/blog/<locale>/*.mdx (docs/blog.md)
├─ features/changelog/    the changelog: entries read from src/content/changelog/<locale>/
│                         <date>-<words>.mdx, all on /changelog (docs/changelog.md)
├─ content/blog/          blog posts, one MDX file per post and language
├─ content/changelog/     changelog entries, one MDX file per change and language
├─ config/site.ts         product name, company, support email (the tagline is in messages)
├─ i18n/                  locales.ts (languages), routing.ts, navigation.ts (Link, useRouter,
│                         getPathname), request.ts, locale.ts (user and request language),
│                         translator.ts (getTranslator for emails), paths.ts (localizedPath),
│                         messages.ts (areas, loadMessages), messages/<locale>/core.json (all UI
│                         text)
├─ lib/auth/              the only place that imports the auth library:
│                         server.ts (config), extension.ts + extensions.ts (auth modules),
│                         client.ts + client-extensions.ts, session.ts (getSession/requireUser),
│                         organization.ts (requireOrg), roles.ts (owner/admin/member helpers),
│                         providers.ts (sign-in providers from env), captcha.ts (bot protection)
├─ lib/billing/           the only place that imports Stripe: plans.ts (limits, display
│                         prices), entitlements.ts (can), types.ts (provider interface),
│                         stripe.ts, local.ts, price-ids.ts, process-event.ts (idempotent),
│                         server.ts (provider, lookups), provider.ts (providers by name),
│                         extension.ts + extensions.ts (billing modules)
├─ lib/db/                schema.ts, auth-schema.ts (generated), billing-schema.ts,
│                         notification-schema.ts, app-schema.ts (product tables), demo-schema.ts,
│                         index.ts (client)
├─ lib/email/             the only place that imports Nodemailer / Resend / React Email: send.ts
│                         (sendEmail), deliver.ts (transports), smtp.ts (SMTP settings from env),
│                         diagnose.ts (explains failures), oauth.ts (pnpm email:oauth), templates/
├─ lib/jobs/              the only place that imports pg-boss: define.ts (defineJob), registry.ts
│                         (every job), email.ts (email retries), cleanup.ts (daily cleanup),
│                         runner.ts (processing), server.ts (enqueue for app code)
├─ lib/logger.ts          createLogger(): JSON lines in production, readable text in development
├─ lib/errors.ts          reportError(): unexpected errors from requests (instrumentation.ts),
│                         jobs and the error pages, handed to error-listeners.ts and
│                         browser-error-listeners.ts
├─ lib/security/         security headers (headers.ts, set in next.config.ts) and the pages'
│                         Content Security Policy (csp.ts, set in proxy.ts; csp-sources.ts)
├─ lib/monitoring/        error reporting (ERROR_REPORTING): report.ts (what's sent, secrets
│                         removed), sentry.ts (Sentry's protocol over fetch, no SDK), client.ts
├─ lib/content/           what the blog and changelog share: listing and checking MDX entries,
│                         drafts, links in the reader's language (mdx.tsx), RSS feeds (feed.ts)
├─ lib/events/            recordEvent(): what happened in an organization, handed to the
│                         listeners in listeners.ts (none by default; an activity log, webhooks)
├─ lib/notifications/     notify() (in-app notification + email per person's choice), types.ts
│                         (every type), unsubscribe.ts (signed one-click unsubscribe tokens)
├─ lib/forms.ts           validate(schema, formData) -> data or one message per field
├─ lib/navigation.ts      navigateWithFullReload() for context changes
├─ lib/routes.ts          SIGNED_IN_ROUTES: the proxy and robots.txt read it
├─ lib/env-schema.ts      the env schema; next.config.ts and drizzle.config.ts validate with it;
│                         modules add theirs through env-module.ts
├─ lib/env.ts             server-only `env` object
├─ instrumentation-node.ts  validates env when a production server starts (`next start`,
│                         Docker), where next.config.ts no longer runs; starts the job runner
│                         when JOBS_RUNNER=app
└─ proxy.ts               language detection and prefixes (next-intl), and the optimistic
                          redirect to /sign-in for SIGNED_IN_ROUTES
e2e/                      Playwright tests (unit tests sit next to the code as *.test.ts)
.github/workflows/ci.yml  the quality gates on GitHub Actions
drizzle/                  SQL migrations written by `pnpm db:generate`; commit them
scripts/                  setup, doctor, new feature, email test and OAuth, jobs worker, seed,
                          production migrations, auth-schema.config.mts
```

Pages in `app/` stay thin and call into `features/`.

## Rules

### Extension points

- Shared code offers registry lists, empty in a fresh copy, where a project's own features plug
  in: `lib/auth/extensions.ts` (auth plugins and callbacks) and `client-extensions.ts`,
  `features/extensions.ts` (UI slots on shared pages, record hooks),
  `features/shell/sidebar-extensions.ts` (items at the bottom of the app's sidebar),
  `features/auth/sign-in-extensions.ts`, `features/projects/form-extensions.ts` (tools in the
  project form), `lib/billing/extensions.ts` and `PROVIDERS` in
  `lib/billing/provider.ts`, env modules in `lib/env-schema.ts` (see `lib/env-module.ts`),
  message areas in `i18n/messages.ts`, `lib/jobs/registry.ts`,
  `lib/jobs/sandbox-cleanup.ts` (the demo's cleanup of data outside the database),
  `lib/error-listeners.ts` and `lib/browser-error-listeners.ts` (what hears about unexpected
  errors), `lib/security/csp-sources.ts` (origins pages may load from),
  `lib/db/schema.ts` and `lib/routes.ts`.
- A feature adds lines to those lists; it doesn't import itself into shared pages, layouts or
  `lib/auth/server.ts`. Slot components read what they need themselves and render nothing when
  they don't apply. Each list's file says what goes in it.

### Auth and sessions

- Server code reads the session only through `requireUser()` / `getSession()` in
  `lib/auth/session.ts`. Under Cache Components a session read must sit inside a `<Suspense>`
  boundary, and for instant navigation that boundary is in the page itself: the exported page
  renders `<Suspense fallback={<PageSkeleton />}>` around an async component that reads the session
  and data (see `features/projects` pages). The layouts' boundaries only cover the first load.
- Changing the auth schema (a Better Auth plugin or user field) is three steps: mirror the change
  in `scripts/auth-schema.config.mts`, run `pnpm auth:generate`, then `pnpm db:generate` and
  `pnpm db:migrate`. The CLI can't load `server.ts` itself because of its `server-only` imports.
- Bot protection (`CAPTCHA_PROVIDER`) checks the endpoints in `CAPTCHA_ENDPOINTS`
  (`lib/auth/captcha.ts`) on the server. A form that calls one gets its token from `useCaptcha()`
  (`features/auth/components/captcha.tsx`), a fresh one per request, or the server refuses it.
- Auth emails are sent through `after()` so response timing never reveals whether an account
  exists. Locally they land in `.outbox/` (`EMAIL_TRANSPORT=outbox`); the e2e tests read links
  there.
- Better Auth rate-limits auth endpoints per client IP in production builds. The e2e tests give
  each test its own `x-forwarded-for` IP instead of disabling the limiter.

### Organizations (tenants)

- `requireOrg()` in `lib/auth/organization.ts` is the tenant boundary. Every org-owned table has
  an `organizationId` column, and every query on it filters by `organization.id` **from
  `requireOrg()`**, never by an organization ID sent from the browser.
- Every mutation follows the four steps in `features/projects/actions.ts`: **who**
  (`requireOrg()`), **what** (Zod), **allowed** (role + `can()`), **write** (scoped to
  `organization.id`). A limit check and its insert share a transaction that locks the
  organization row, so concurrent requests can't both pass the limit.
- A record from another organization is **not found** (404), never "forbidden": the response
  must not reveal that it exists. Every new feature gets an e2e test for this, like the one in
  `e2e/projects.spec.ts`.
- Organization permissions are enforced by Better Auth's organization plugin on its endpoints,
  and by `requireOrgRole()` / `hasRole()` in our own actions. `lib/auth/roles.ts` also decides
  what the UI shows; hiding a button is never the security check.
- A session can point at an organization the user has since left or been removed from.
  `requireOrg()` redirects to `/organizations/new` in that case; keep that path working.

### Billing (non-negotiable)

- The **webhook is the only source of truth** for subscription state. Never grant access from
  the checkout success redirect. The same goes for one-time purchases: only the webhook records
  them (`billing_purchase`, once per purchase ID, after reading the payment back as paid).
- Verify the webhook signature. Processing is **idempotent**: processed event IDs are stored in
  the same transaction as their effects.
- Code checks **entitlements**, never plan names: `can(plan, "projects", used)` with `plan` from
  `getEntitlements(organization.id)`. All limits are defined once, in `lib/billing/plans.ts`.
- If a plan gets a trial, it starts once per organization (`trialDaysFor()`), and trial state
  comes from the webhook like every other status. A per-member plan's quantity is set at
  checkout; nothing here changes it when members change, and it's never set from a request.
- The billing customer is the **organization**, and only owners and admins may start checkout or
  open the portal (`requireOrgRole("admin")` in `features/billing/actions.ts`).
- Webhook events can arrive out of order, so every provider re-reads the subscription's current
  state from its API instead of trusting the event's copy. Keep it that way.
- Webhook processing lives in `process-event.ts` behind a small store interface; the unit tests
  run it against an in-memory store to cover duplicates and rollbacks. Change both together.
- The local billing provider must stay unusable on a real domain (env-schema refuses it unless
  `NEXT_PUBLIC_APP_URL` is localhost). Never weaken that check, or the seed script's matching one.

### Navigation (Next.js 16)

- Next.js keeps a visited page mounted but hidden for back-navigation, React state included.
  Client forms that navigate away on success must reset their pending state (and the form)
  first, or a returning visitor finds a disabled button.
- Don't call `router.refresh()` right after `router.push()`: the refresh re-renders the OLD
  route and can override the navigation. A push already fetches fresh data for dynamic pages.
  Use `refresh()` (from `next/cache`, in a Server Action) or `router.refresh()` only when you
  stay on the same page.
- When the user's context changes (sign-out, account deletion, switching, leaving or deleting
  an organization), use `navigateWithFullReload()` so no hidden page keeps the old data.
- `usePathname()` (and other URL reads) in a layout must sit inside `<Suspense>`, or dynamic
  routes like `/projects/[id]` fail the build. See `features/shell/components/app-sidebar.tsx`.
- Client code imports `Link`, `useRouter` and `usePathname` from `@/i18n/navigation`, never
  from `next/link` or `next/navigation`, so links keep the language prefix.

### Interface conventions

What "easy to use" means here, so every feature looks and behaves the same:

- Before writing a control, look in `src/components/` and the reference feature for one that
  exists: `ConfirmAction` (destructive actions), `Dialog` (a form opened from a button),
  `TextField` + `useFieldErrorText()` (fields and their errors), `FormMessage` (a form's result),
  `StartLink` and `PricingPlans` (public calls to action), `navigateWithFullReload()` (context
  changes). Reuse beats a near-copy; a new shared piece is made only when a second feature needs
  it (principle 1).
- Anything destructive or hard to undo (delete, revoke, disconnect, turn off) goes through
  `ConfirmAction`, whose text says what will happen and what stays.
- Forms show a pending state (a disabled button with `Spinner`), errors next to their field, and
  one success or failure message. A message says what happened and what to do next ("Turn on
  two-factor in your account settings, then try again"), never only "Forbidden".
- A list with nothing in it says so and points to the next step, like the projects list.
- A page's list comes first; the form that adds to it opens in a `Dialog` from the page's primary
  button (`NewProjectDialog`). At a plan limit the button gives way to one message and a link to
  the plans, while the action still checks the limit itself.
- One primary button per view; other actions use the `outline` or `ghost` variants.
- A link that looks like a button is `<Link className={buttonVariants(...)}>` (or `<a>` for a
  download). `Button` is Base UI's and must render a real `<button>`: `render={<Link />}` logs an
  error on every page that shows it.
- Every control has an accessible name (label, `aria-label`): the e2e tests find elements by role
  and name, so a missing one fails them. Check pages at phone width too.
- Anything a page loads from another site (a script, a frame, a fetch, an upload to storage)
  needs its origin in `lib/security/csp-sources.ts`; the Content Security Policy blocks the rest,
  and the e2e tests fail on what it blocks (`docs/security.md`).
- Keep `"use client"` components small and at the leaves. A heavy browser-only library (a
  payment script, a QR code renderer) is imported only by the component that needs it, never
  from a shared layout or provider, so other pages don't download it.

### Languages (i18n)

- No interface text in code: every string a user sees (labels, errors, emails, page titles) is a
  key in **every** language's folder in `src/i18n/messages/` (areas merged by `messages.ts`).
  `src/i18n/messages.test.ts` fails when languages differ in keys, placeholders or tags. See
  `docs/i18n.md`.
- Zod messages are keys in the `validation` messages; Server Actions return text translated with
  `getTranslations()`. Better Auth errors are translated by code (`useAuthErrorText()`).
- Emails use the recipient's saved language (`user.locale`, via `getTranslator(localeOf(user))`);
  invitations use the inviter's. Never send an email in a hard-coded language.
- `src/i18n/request.ts` reads the language from the route segment (pages stay prerenderable)
  and, in Server Actions where that throws, from the proxy's request header. Keep both paths.
- Dates and numbers go through next-intl's formatter (`getFormatter()`/`useFormatter()`), prices
  through `formatPrice()`, never `toLocaleString()` with a fixed locale.

### Marketing and SEO

- Never hard-code the product name, company or support email: use `site` from
  `src/config/site.ts`, so rebranding stays a one-file change. The tagline and description are
  messages (`site.*`), so they can be translated.
- Prices on public pages come from `PricingPlans` (shared with Settings > Billing), which reads
  `src/lib/billing/plans.ts`. Don't duplicate plan data in marketing copy.
- Marketing pages must stay prerenderable: no session reads at the top level. The header's
  "Dashboard" link uses `mightBeSignedIn()` (cookie only, inside Suspense).
- Calls to action on public pages ("Get started", plan cards) go through `StartLink`
  (`features/marketing/components/start-link.tsx`) or `PricingPlans`, which send signed-in
  visitors into the app ("User journeys" above). Never a plain link to `/sign-up`.
- New public pages go in `src/app/sitemap.ts` (it lists every language), or, for a feature's
  own pages, in `sitemapPages` in `src/features/extensions.ts` (as the blog does); new signed-in route
  prefixes go in `SIGNED_IN_ROUTES` in `src/lib/routes.ts` (and, under `(app)`, the sidebar),
  which `src/signed-in-routes.test.ts` checks. Signed-in layouts export
  `robots: { index: false }`.
- The terms and privacy pages are marked as placeholders (`LegalPage placeholder`) until real
  documents replace them; don't remove the marker without replacing the content.
- Avoid `new Date()` in prerendered code (pages, sitemap): Cache Components treats it as
  request-time data.

### Dependencies

Products built from this codebase are often commercial, so every open-source library added (or
proposed as a replacement) must be all four of these. If no candidate meets them, ask instead of
compromising.

- **Stable:** a stable release (no alpha, beta, canary or release-candidate versions), actively
  maintained (a release or meaningful commit in the last 6 months) and widely used in production.
- **Secure:** no unpatched high or critical advisories (`pnpm audit --prod`), a maintainer who
  responds to security reports, and compatible with pnpm's supply-chain policy for the lockfile.
- **Commercially usable:** a permissive license (MIT, MIT-0, Apache-2.0, BSD-2/3-Clause, ISC or
  similar), checked with `pnpm licenses list --prod`. Never GPL, AGPL, SSPL, BSL, "non-commercial"
  or unknown licenses; ask before adding LGPL or MPL code.
- **Highly extensible:** supports providers through adapters, transports or plugins and standard
  protocols, so adding a provider is configuration or a small adapter, not a rewrite. Avoid
  libraries locked to one vendor's service. The library is still imported only in its own
  `src/lib/<area>/` folder (principle 2).

When reporting the change, name the library and version you chose, its license, and why it meets
these criteria better than the alternatives.

### Email

- Delivery must work with any standard SMTP provider, and at minimum with **QQ Mail, Gmail and
  Outlook** (Outlook.com and Microsoft 365). The sending library must support SMTP over TLS
  (implicit TLS and STARTTLS), password login including app passwords and QQ Mail's authorization
  code, and OAuth2 (XOAUTH2), which Gmail and Microsoft accounts increasingly require.
- Providers are chosen by environment variables (host, port, security, credentials), not by code
  branches per provider. Provider APIs such as Resend are extra transports, never the only one.
- The local outbox (`EMAIL_TRANSPORT=outbox`) stays the default, so local development needs no
  email account (principle 3).
- `sendEmail()` sends immediately and queues a retry only when sending fails (`emailJob` in
  `src/lib/jobs/email.ts`). Keep emails going through it, not straight to `deliver.ts`.
- Mutations call `recordEvent()` (`src/lib/events/server.ts`) after the write, as
  `features/projects/actions.ts` does; organization changes made through Better Auth are recorded
  in the after-hook of `lib/auth/server.ts`. New event types go in `src/lib/events/types.ts`.
- Telling members about an event goes through `notify()` (`src/lib/notifications/server.ts`), not
  a hand-sent email, so people's choices and one-click unsubscribe apply. Only security and
  billing problems are `essential`. See `docs/notifications.md`.

### Background jobs

- Jobs are defined with `defineJob()` and listed in `src/lib/jobs/registry.ts`; app code queues
  them with `enqueue()` from `@/lib/jobs/server`. See `docs/jobs.md`.
- Job code also runs outside Next.js (`pnpm jobs:work`), so it uses the `env` and `db` it's
  given and never imports `server-only` modules (`@/lib/env`, `@/lib/db`, `@/lib/auth/*`).
- A job can run more than once; make it safe to repeat. Tenant-owned work takes the
  organization ID from `requireOrg()` when it's queued, never from the browser.
- Every way of running jobs must keep working: `JOBS_RUNNER=app` (the default; local
  development needs nothing else), `worker` and `cron`. Scheduled work is `daily: true`, which
  means the same thing in all three.

## Pitfalls (each one has happened here)

Symptoms, causes and background for each are in [`docs/pitfalls.md`](docs/pitfalls.md); read the
section for the area you're changing before you start.

- A page that reads the session or data wraps its content in its own `<Suspense>` with
  `PageSkeleton`; otherwise `pnpm dev` logs "uncached data" errors on every visit.
- Don't make a redirect inside `<Suspense>` the normal path: it arrives as a late full reload.
  Send users straight to the page they'll end up on.
- Build input ids with `useId()`, never from the field name: one page can hold two forms.
- The catch-all 404 page sets its own title and `instant = false`; `not-found.tsx` metadata
  doesn't stick on the client.
- A page-level `grid` column is `grid-cols-[minmax(0,1fr)]`: a plain column grows to its widest
  child (a tab row, a table), and the whole page scrolls sideways on a phone.
- An inline `<script>` from a client component is only for the server's HTML: switching language
  rebuilds the root in the browser, where React warns about it. See `theme-provider.tsx`.
- After a change, leave for a page showing that data with a full load (`<a>`), not a prefetched
  `<Link>`.
- Nothing appears only after hydration above something clickable: it moves the page under the
  person's tap. The server renders what most browsers will show.
- Job and instrumentation code never imports `@/i18n/navigation` (use `localizedPath()`) or
  `server-only` modules.
- Message keys never contain dots: next-intl treats them as nesting.
- Local database URLs use `127.0.0.1`, not `localhost` (which can resolve to IPv6 only).
- Jobs must be safe to repeat; bursty ones set `dedupeKey`. A queue's policy is fixed at creation.
- E2E: filter locators by `visible: true` and by run-unique data, use `exact: true` for names
  that prefix others, and wait for a Server Action's response when the URL doesn't change.
  Don't run them while `pnpm dev` uses the same database: its job runner takes the tests' jobs.
  A test that needs more than the 60-second timeout is split, not given more time. Locally the
  configs run a quarter of the cores: more workers overload the machine and time tests out.

## Code conventions

- Comments explain _why_, not _what_. No dead code and no TODOs in committed code.
- Server code logs with `createLogger()` (`lib/logger.ts`), not `console`, so production logs
  stay one JSON object per line. An error the code can't handle is thrown, not only logged:
  requests and jobs report it (`docs/monitoring.md`).
- No `any` without a comment justifying it. No secrets in the repo; every variable goes in
  `src/lib/env-schema.ts` and `.env.example`, documented inline.
- Tailwind: use tokens (`bg-primary`), never raw palette colors (`bg-blue-600`). Variants via
  `cn()` + `class-variance-authority`.
- Keep the shadcn/ui license notice in `THIRD_PARTY_NOTICES.md` as long as its components are in
  `src/components/ui/`.

## Quality gates (a change is done when these pass)

- `pnpm check` (typecheck, lint, format check, unit tests), `pnpm build` and `pnpm test:e2e`
  all pass with zero errors. The e2e run needs Postgres up (`pnpm db:up`). CI
  (`.github/workflows/ci.yml`) runs the same gates on every pull request and push to `main`;
  a new environment variable the app requires must be added to its `env` too.
- Unit tests cover entitlement logic, webhook handling (including duplicate events) and env
  validation; extend them when you change those areas.
- Playwright covers the money path with the local billing provider: sign up -> subscribe ->
  webhook -> entitlement unlocked -> cancel -> access reverts. Keep it green.
- Passing tests show the code does what it was written to do, not that it does the right thing
  for everyone. A change to something people see is checked for every visitor in "User
  journeys" who can reach it: an e2e test for each way in whose destination depends on who's
  visiting, and for interface changes a look at the running page signed out and signed in.

## How to work here

- If a requirement is ambiguous, ask instead of assuming.
- When a bug takes more than one attempt to understand, add it to `docs/pitfalls.md` (symptom,
  cause, what to do) and its one-line rule to "Pitfalls" above, so it isn't hit twice.
- Report what you verified and what you didn't; quote actual test output rather than "should
  work".
- Machine-specific notes (local paths, tool quirks of one computer) go in `CLAUDE.local.md`,
  which is gitignored.
- Commits, tags and pull requests are made as the repository's own git user (its configured
  `user.name` and `user.email`), with no AI attribution: no `Co-Authored-By` trailer naming an AI
  assistant and no "Generated with" line, in messages or descriptions.
- When merging a new Kitewell version, follow `docs/updating.md` and the version's upgrade notes
  in `CHANGELOG.md`. Above all, once the project has migrations of its own, never take the kit's
  migration files: regenerate with `pnpm db:generate`, or the kit's migration is silently skipped.
