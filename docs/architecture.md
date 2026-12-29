# Architecture

Where everything lives, folder by folder. [`AGENTS.md`](../AGENTS.md) has the short version and
the rules; read the part of this map for the area you're changing.

## Start here: six files, in the order a request meets them

```
proxy.ts → (app)/layout.tsx → projects page → queries.ts / actions.ts → can() on plans.ts → schema
                                                     ↑ features/extensions.ts plugs features into shared pages
```

1. `src/proxy.ts`: adds the language prefix and sends signed-out visitors of a signed-in route to
   `/sign-in`. It only redirects: it's never the security check.
2. `src/app/[locale]/(app)/layout.tsx`: the signed-in shell. `requireOrg()` here gives every page
   below it a user and an active organization, or redirects.
3. `src/features/projects/queries.ts` and `actions.ts`: the reference feature. Every query filters
   by the organization from `requireOrg()`; every action follows the four steps at the top of
   `actions.ts` (who, what, allowed, write).
4. `src/config/plans.ts` and `src/lib/billing/entitlements.ts`: each plan's limits, and `can()`,
   which the actions ask before creating anything. Code checks entitlements, never plan names.
5. `src/features/extensions.ts`: the lists a feature adds itself to (slots on shared pages, record
   hooks, the organization's data export) instead of editing pages it doesn't own.
6. `src/lib/db/schema.ts`: every table, product tables in `app-schema.ts`, each with an
   `organizationId`.

After those, the rest of this page is a map to look things up in.

## Folder by folder

```
src/
├─ app/
│  ├─ [locale]/           every page, under the language segment (root layout.tsx here):
│  │  ├─ (marketing)/     landing, pricing, blog, terms, privacy (public, mostly static)
│  │  ├─ (auth)/          sign-in, sign-up, reset password
│  │  ├─ (setup)/         signed in, no organization needed: create/pick one, accept invitation,
│  │  │                   /account (profile, password, account deletion)
│  │  ├─ (app)/           signed in with an active organization; layout.tsx calls requireOrg();
│  │  │                   sidebar shell, /dashboard, /projects, /notifications, /settings/*
│  │  └─ billing/local/   test checkout + portal for BILLING_PROVIDER=local (404 otherwise)
│  ├─ opengraph-image.tsx, icon.svg, favicon.ico, apple-touch-icon.png, sitemap.ts, robots.ts
│  │                                  search and share metadata (pages: lib/seo.ts)
│  ├─ api/billing/webhook/route.ts   what the provider reports: subscriptions, purchases
│  ├─ api/billing/portal/route.ts    "Manage billing": on to the provider's page, in a new tab
│  ├─ api/jobs/run/route.ts          processes due jobs when JOBS_RUNNER=cron (404 otherwise)
│  ├─ api/errors/route.ts            errors the browser's error pages report (lib/monitoring)
│  ├─ api/analytics/route.ts         page views, sent on to the analytics service (lib/analytics)
│  └─ global-error.tsx    when the root layout fails ([locale]/error.tsx for pages)
├─ components/ui/         shadcn/ui primitives only, no business logic
├─ components/            composed components shared across features
├─ features/<name>/       product logic: actions.ts, queries.ts, components/
│                         (features/projects is the reference feature that new ones copy)
├─ features/shell/        the sidebar and settings navigation; sidebar-extensions.ts (items at the
│                         sidebar's bottom, such as "What's new")
├─ features/demo/         the public demo (DEMO_MODE, docs/demo.md): sandboxes, sample data,
│                         tour, inbox (/inbox); renders nothing unless it's on
├─ features/extensions.ts what features add to pages they don't own (UI slots, record hooks)
├─ features/site-extensions.ts what features add to every page and the public site (page
│                         views, header and footer links, sitemap); public pages load its imports
├─ features/marketing/    site header and footer, FAQ, legal page layout
├─ features/blog/         the blog: posts read from src/content/blog/<locale>/*.mdx (docs/blog.md)
├─ features/changelog/    the changelog: entries read from src/content/changelog/<locale>/
│                         <date>-<words>.mdx, all on /changelog (docs/changelog.md)
├─ content/blog/          blog posts, one MDX file per post and language
├─ content/changelog/     changelog entries, one MDX file per change and language
├─ config/                what you change first, all of it yours: site.ts (product name, company,
│                         support email; the tagline is in messages), theme.ts (colors, corners,
│                         hero), plans.ts (prices, limits, trials, currency), navigation.ts (the
│                         sidebar's pages)
├─ i18n/                  locales.ts (languages), routing.ts, navigation.ts (Link, useRouter,
│                         getPathname), request.ts, locale.ts (user and request language),
│                         translator.ts (getTranslator for emails), paths.ts (localizedPath),
│                         messages.ts (areas, loadMessages), messages/<locale>/core.json (the
│                         kit's UI text), app.json (your features' text)
├─ lib/auth/              the only place that imports the auth library:
│                         server.ts (config), extension.ts + extensions.ts (auth modules),
│                         client.ts + client-extensions.ts, session.ts (getSession/requireUser),
│                         organization.ts (requireOrg), roles.ts (owner/admin/member helpers),
│                         providers.ts (sign-in providers from env), captcha/ (bot protection),
│                         demo/ (the public demo's accounts), internal/ (member rules,
│                         organization events, the cookie prefix)
├─ lib/billing/           the only place that imports Stripe: plans.ts (config/plans.ts with
│                         its helpers), entitlements.ts (can), types.ts (provider interface),
│                         server.ts (provider, lookups), provider.ts (providers by name),
│                         local.ts, extension.ts + extensions.ts (billing modules),
│                         stripe/ (the Stripe provider), internal/ (price IDs, the
│                         idempotent event processing, plan changes, the catalog)
├─ lib/db/                schema.ts, auth-schema.ts (generated), billing-schema.ts,
│                         notification-schema.ts, app-schema.ts (product tables), demo-schema.ts,
│                         index.ts (client), locks.ts (lockOrganization)
├─ lib/email/             the only place that imports Nodemailer / Resend / React Email: send.ts
│                         (sendEmail), deliver.ts (transports), smtp.ts (SMTP settings from env),
│                         diagnose.ts (explains failures), oauth.ts (pnpm email:oauth), templates/
├─ lib/jobs/              the only place that imports pg-boss: define.ts (defineJob), registry.ts
│                         (every job), email.ts (email retries), cleanup.ts (daily cleanup),
│                         runner.ts (processing), server.ts (enqueue for app code)
├─ lib/logger.ts          createLogger(): JSON lines in production, readable text in development
├─ lib/errors/            reportError() (index.ts): unexpected errors from requests
│                         (instrumentation.ts), jobs and the error pages, handed to the
│                         listeners in listeners.ts and browser-listeners.ts
├─ lib/security/         security headers (headers.ts, set in next.config.ts) and the pages'
│                         Content Security Policy (csp.ts, set in proxy.ts; csp-sources.ts)
├─ lib/monitoring/        error reporting (ERROR_REPORTING): report.ts (what's sent, secrets
│                         removed), sentry.ts (Sentry's protocol over fetch, no SDK), client.ts
├─ lib/analytics/        product analytics (ANALYTICS_PROVIDER): privacy.ts (what may be sent,
│                         anonymous visitors), posthog.ts (capture API over fetch, no SDK),
│                         server.ts (the events sent, the opt-out)
├─ lib/content/           what the blog and changelog share: listing and checking MDX entries,
│                         drafts, links in the reader's language (mdx.tsx), RSS feeds (feed.ts)
├─ lib/events/            recordEvent(): what happened in an organization, handed to the
│                         listeners in listeners.ts (analytics; an activity log, webhooks)
├─ lib/notifications/     notify() (in-app notification + email per person's choice), types.ts
│                         (every type), unsubscribe.ts (signed one-click unsubscribe tokens)
├─ lib/forms.ts           validate(schema, formData) -> data or one message per field
├─ lib/navigation.ts      navigateWithFullReload() for context changes
├─ lib/routes.ts          SIGNED_IN_ROUTES: the proxy and robots.txt read it
├─ lib/env/               the server-only `env` object (index.ts); schema.ts, the env schema,
│                         which next.config.ts and drizzle.config.ts validate with; modules add
│                         theirs through module.ts
├─ lib/url/               reading the address bar: paging.ts (?page=), search-params.ts
│                         (filters, buildHref()), and the hostile inputs their tests share
├─ instrumentation-node.ts  validates env when a production server starts (`next start`,
│                         Docker), where next.config.ts no longer runs; starts the job runner
│                         when JOBS_RUNNER=app
└─ proxy.ts               language detection and prefixes (next-intl), and the optimistic
                          redirect to /sign-in for SIGNED_IN_ROUTES
e2e/                      Playwright tests (unit tests: __tests__/ beside the code they test)
.github/workflows/ci.yml  the quality gates on GitHub Actions, each e2e suite in its own job
.github/actions/setup/    what every CI job starts with: pnpm, Node.js, dependencies, browser
drizzle/                  SQL migrations written by `pnpm db:generate`; commit them
scripts/                  setup, doctor, email test and OAuth, jobs worker, seed,
                          production migrations, auth-schema.config.mts
```

Pages in `app/` stay thin and call into `features/`. "The only place that imports" is enforced:
`eslint.config.mjs` refuses a vendor library (`VENDORS`) and another area's `internal/` folder
(`INTERNALS`) anywhere else, and `scripts/__tests__/eslint-boundaries.test.mts` checks the rule.

Unit tests sit in a `__tests__/` folder beside the code they test (`lib/billing/entitlements.ts`
is tested by `lib/billing/__tests__/entitlements.test.ts`), so a folder lists its own files once,
in any editor.

## Extension points

A feature reaches code it doesn't own only by adding a line to one of these lists; it never
imports itself into shared pages, layouts or `lib/auth/server.ts`. Each file says what goes in
it. When something appears on a page and you can't see where from, look here first. All paths
are under `src/`; every list is empty or nearly so in a fresh copy.

- `lib/auth/extensions.ts` (auth plugins and callbacks) and `lib/auth/client-extensions.ts` (their
  browser side)
- `lib/auth/organization-roles.ts`: roles organizations define for themselves
- `features/extensions.ts`: UI slots on shared signed-in pages, record hooks, data-export parts
- `features/site-extensions.ts`: every page and the public site (every page downloads what this
  file imports)
- `features/shell/sidebar-extensions.ts`: items at the bottom of the app's sidebar
- `features/auth/sign-in-extensions.ts`: sign-in steps and buttons
- `features/projects/form-extensions.ts`: tools in the project form
- `lib/billing/extensions.ts` (billing hooks) and `PROVIDERS` in `lib/billing/provider.ts`
  (payment providers by name)
- env modules in `lib/env/schema.ts` (see `lib/env/module.ts`)
- message areas in `i18n/messages.ts`
- `lib/jobs/registry.ts`: every background job
- `lib/jobs/sandbox-cleanup.ts` and `lib/jobs/organization-cleanup.ts`: data outside the database,
  removed when a demo sandbox or a deleted organization goes
- `lib/errors/listeners.ts` and `lib/errors/browser-listeners.ts`: what hears about unexpected
  errors, on the server and in the browser
- `lib/security/csp-sources.ts`: origins pages may load from
- `lib/db/schema.ts`: every table file
- `lib/routes.ts`: `SIGNED_IN_ROUTES`, pages that need a signed-in user
