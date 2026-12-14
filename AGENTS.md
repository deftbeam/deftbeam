# AGENTS.md

Standing rules for changing this repository, for people and AI coding agents alike (Codex, Claude
Code and others read this file). Setup, scripts and how-tos are in [`README.md`](README.md); each
area has a page in [`docs/`](docs/).

Keep this file under 32 KiB: Codex stops reading there
(`scripts/__tests__/agent-instructions.test.mts` checks it). Long reference material goes in `docs/`
with a pointer here, and what concerns one tool goes in that tool's own file (`CLAUDE.md` for Claude
Code).

## What this repo is

A multi-tenant SaaS application built on the Deftbeam starter kit: Next.js with sign-in,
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
- **Member**: a user in an organization, with a role: owner, admin, billing manager, member or
  viewer, each a set of permissions (`lib/auth/permissions.ts`). Invitations become members when
  accepted; pending ones count toward the member limit, except viewers, who take no seat.
- **Plan and subscription**: one subscription per organization, mirrored in `billing_account` by
  the webhook only. Its status gives the effective plan, whose `Limits` (members, projects,
  storageMb) are checked with `can()` (`config/plans.ts`). The plan model also supports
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
- **Admin or owner** of it: changes settings and invites; owners and billing managers buy;
  members and viewers see the same pages without those controls, and viewers create nothing
  (`lib/auth/permissions.ts`).

Where each way in leads:

- **"Get started", "Sign in" (home page, header):** signed out → `/sign-up`, `/sign-in`; signed in
  → `/dashboard` (the proxy, before the form). Public pages show everyone the same links.
- **Pricing card of a paid plan:** signed out → `/sign-up`; signed in → `/settings/billing` (owners
  and billing managers buy there).
- **Pricing card of the free plan:** signed out → `/sign-up`; signed in → `/dashboard`.
- **`/sign-in`, `/sign-up` (typed or bookmarked):** signed out → the form; signed in →
  `callbackUrl` (or StartLink's `signedIn`), else `/dashboard`; a session that ended → the
  sign-in form (`?session=ended`).
- **A signed-in page (`SIGNED_IN_ROUTES`):** signed out → `/sign-in?callbackUrl=...` (proxy); signed
  in → the page; without an organization, `/organizations/new`.
- **Invitation link:** signed out → sign-in or sign-up, then back to it; signed in → the invitation.
- **"Blog" (header, footer), a post's address:** signed out → `/blog`, the post; signed in → the
  same.
- **"Changelog" (footer), "What's new" (app sidebar):** signed out → `/changelog`; signed in → the
  same.
- **A page only admins may open, as a member:** signed out → (sign-in); signed in → 404, and no link
  to it.
- **"Try the live demo" (`DEMO_MODE` only):** signed out → `/demo`, then a new sandbox's dashboard;
  signed in → the same: a fresh sandbox replaces the session.
- **Demo inbox, "Open as" on an invitation:** signed out → (sign-in); signed in → signed in as the
  invitee, on the invitation.

In a public demo (`DEMO_MODE`, `docs/demo.md`) "Get started" and plan cards lead signed-out
visitors to `/demo`, and `/sign-in` and `/sign-up` offer a sandbox instead of their forms.

A new way in (a page linked from outside, an email link, a button on a public page) gets an entry
here in the same change.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

The block above matters: this project runs Next.js 16 with Cache Components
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

## Where things are

The full map, folder by folder, is [`docs/architecture.md`](docs/architecture.md); read the part
for the area you're changing. In short:

- `src/app/[locale]/`: every page, under the language segment: `(marketing)` public pages,
  `(auth)` sign-in and sign-up, `(setup)` signed in without an organization, `(app)` signed in
  with one (its layout calls `requireOrg()`). `src/app/api/`: the billing webhook, the jobs cron
  route, error and CSP reports. Pages stay thin and call into `features/`.
- `src/features/<name>/`: product logic (`actions.ts`, `queries.ts`, `components/`);
  `features/projects` is the reference feature that new ones copy (the `new-feature` skill).
- `src/lib/<area>/`: one folder per vendor or concern (auth, billing, db, email, jobs, events,
  notifications, monitoring, analytics, security, content), each the only importer of its library.
- `src/components/ui/`: shadcn/ui primitives only; `src/components/`: shared composed components.
- `src/i18n/`: languages, routing and `messages/<locale>/<area>.json` (all interface text).
- `src/config/`: what an owner edits first (`site.ts` name and company, `theme.ts`, `plans.ts`
  prices and limits, `navigation.ts` the sidebar); `src/lib/env/schema.ts`: every environment
  variable; `src/proxy.ts`: language prefixes and the optimistic sign-in redirect.
- `e2e/`: Playwright tests (unit tests: `__tests__/` beside the code); `drizzle/`: migrations;
  `scripts/`: the `pnpm` scripts; `docs/`: one page per area; `.agents/skills/`: step-by-step
  procedures.

## Rules

### Extension points

- Shared code offers registry lists, empty in a fresh copy, where a project's own features plug
  in: `lib/auth/extensions.ts` (auth plugins and callbacks) and `client-extensions.ts`,
  `lib/auth/organization-roles.ts` (roles organizations define for themselves),
  `features/extensions.ts` (UI slots on shared pages, record hooks),
  `features/site-extensions.ts` (every page and the public site),
  `features/shell/sidebar-extensions.ts` (items at the bottom of the app's sidebar),
  `features/auth/sign-in-extensions.ts`, `features/projects/form-extensions.ts` (tools in the
  project form), `lib/billing/extensions.ts` and `PROVIDERS` in
  `lib/billing/provider.ts`, env modules in `lib/env/schema.ts` (see `lib/env/module.ts`),
  message areas in `i18n/messages.ts`, `lib/jobs/registry.ts`,
  `lib/jobs/sandbox-cleanup.ts` and `organization-cleanup.ts` (data outside the database, when
  a demo sandbox or a deleted organization goes),
  `lib/errors/listeners.ts` and `lib/errors/browser-listeners.ts` (what hears about unexpected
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
  (`lib/auth/captcha/captcha.ts`) on the server. A form that calls one gets its token from
  `useCaptcha()` (`features/auth/components/captcha.tsx`), a fresh one per request, or the server
  refuses it.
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
- Every table has a line in `lib/data-export/tables.ts`: which data exports include it, or why
  none does; its test fails otherwise. An organization's records go in `organizationExporters`
  and a person's data in `accountExporters`, fields named one by one, never secrets
  (`docs/privacy-and-data.md`).
- Code checks **permissions**, never role names (records are created only with
  `records: create`, which viewers lack): `requirePermission({ billing: ["manage"] })` in
  actions, `hasPermission(member, ...)` in pages (the member from `requireOrg()`, which carries
  what's withheld in this request; another person's role string for checks about them). Each role's permissions are defined once,
  in `lib/auth/permissions.ts`, which Better Auth's organization plugin also enforces; its test
  holds the whole table. Hiding a button is never the security check.
- An organization-owned table whose rows outlive the organization (`set null`, not `cascade`)
  decides what deleting it strands; something paid for or in use refuses the deletion
  (`beforeDeleteOrganization`), with an e2e test, and is listed in
  `lib/db/organization-deletion.ts`, whose test fails otherwise (`docs/organizations.md`, rule 4).
- A session can point at an organization the user has since left or been removed from.
  `requireOrg()` redirects to `/organizations/new` in that case; keep that path working.

### Billing (non-negotiable)

- Only the **billing event processing** writes subscription state, always from the provider's
  current state (`applyBillingEvent()`): the webhook, a repair (`readSubscription`), or the
  return from checkout reading that checkout back (`readCheckout`), never the redirect itself. The same goes for one-time purchases: only the webhook records
  them (`billing_purchase`, once per purchase ID, after reading the payment back as paid).
- Verify the webhook signature. Processing is **idempotent**: processed event IDs are stored in
  the same transaction as their effects.
- Code checks **entitlements**, never plan names: `can(plan, "projects", used)` with `plan` from
  `getEntitlements(organization.id)`. All limits are defined once, in `config/plans.ts`.
- If a plan gets a trial, it starts once per organization (`trialDaysFor()`), and trial state
  comes from the webhook like every other status. A per-member plan's quantity is set at
  checkout; nothing here changes it when members change, and it's never set from a request.
- The billing customer is the **organization**, and only members with `billing: manage` may
  start checkout or open the portal (`requirePermission()` in `features/billing/actions.ts`).
- Webhook events can arrive out of order, so every provider re-reads the subscription's current
  state from its API instead of trusting the event's copy. Keep it that way.
- Webhook processing lives in `process-event.ts` behind a small store interface; the unit tests
  run it against an in-memory store to cover duplicates and rollbacks. Change both together.
- The local billing provider must stay unusable on a real domain (`lib/env/schema.ts` refuses it
  unless `NEXT_PUBLIC_APP_URL` is localhost). Never weaken that check, or the seed script's
  matching one.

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

- Design system, theme (`src/config/theme.ts`, `src/app/palettes.css`) and templates:
  [`docs/design.md`](docs/design.md); copy a template and its tokens.
- Reuse `src/components/` and Projects first: `BrandMark`, `ConfirmAction`, `Dialog`, `TextField` +
  `useFieldErrorText()`, `FormMessage`, `StartLink`, `PricingPlans`, `navigateWithFullReload()`;
  for lists `SearchForm`, `FilterPills`, `EmptyState`, `Pagination`, `buildHref()` and
  `contains()` (`docs/design.md`, "Components").
  Add a shared component only when a second feature needs it (principle 1).
- Destructive or hard-to-undo actions (delete, revoke, disconnect, turn off) use `ConfirmAction`,
  saying what happens and what stays.
- Forms show a pending state (disabled button with `Spinner`), errors next to fields, and one
  actionable result message, never only "Forbidden".
- Empty lists say so and point to the next step, like Projects.
- Lists come first; add forms open in a `Dialog` from the primary button (`NewProjectDialog`). At a
  plan limit the button gives way to a message and plans link; the action still enforces the limit.
- One primary button (`bg-cta`, `shadow-cta`) per view; other actions use `outline` or `ghost`.
  Brand/selected/icons use `primary` (`fill-primary/15` duotone), cards use `shadow-card`, headings
  use `600`/`700`, numbers use `tabular-nums`, icons use `lucide-react` (no emojis).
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
  `src/i18n/__tests__/messages.test.ts` fails when languages differ in keys, placeholders or tags.
  See `docs/i18n.md`.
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
  `src/config/plans.ts`. Don't duplicate plan data in marketing copy.
- Marketing pages must stay fully prerendered: no session or cookie reads, not even inside
  Suspense (a request-time read makes the whole page render per request, about 10× slower).
  Signed-in visitors are told apart by `src/proxy.ts` on `/sign-in` and `/sign-up`; only a public
  demo's header reads the cookie (`mightBeSignedIn()`).
- Calls to action on public pages ("Get started", plan cards) go through `StartLink`
  (`features/marketing/components/start-link.tsx`) or `PricingPlans`, whose `/sign-up` link
  carries where signed-in visitors go ("User journeys" above). Never a plain link to `/sign-up`.
- A public page's metadata comes from `pageMetadata()` (`src/lib/seo.ts`): its canonical
  address, languages and share tags from its own title and description; forms use `NOT_INDEXED`.
- New public pages go in `src/app/sitemap.ts` (it lists every language), or, for a feature's
  own pages, in `sitemapPages` in `src/features/site-extensions.ts` (as the blog does); new signed-in route
  prefixes go in `SIGNED_IN_ROUTES` in `src/lib/routes.ts` (and, under `(app)`, the sidebar),
  which `src/__tests__/signed-in-routes.test.ts` checks. Signed-in layouts export
  `robots: { index: false }`.
- The terms and privacy pages are placeholders (`PLACEHOLDER_LEGAL_PAGES`,
  `features/marketing/legal.ts`: a notice, `noindex`, not in the sitemap) until real documents
  replace them; don't take a page off that list without replacing its content.
- Avoid `new Date()` in prerendered code (pages, sitemap): Cache Components treats it as
  request-time data.

### Dependencies

Products built from this codebase are often commercial, so every library added (or proposed as a
replacement) must be stable (no pre-releases; maintained), secure (no unpatched high or critical
advisories in `pnpm audit --prod`), permissively licensed (`pnpm licenses list --prod`; never
GPL, AGPL, SSPL, BSL or unknown; ask before LGPL or MPL) and extensible through adapters, imported
only in its own `src/lib/<area>/` folder. If none qualifies, ask. The criteria in full, and what
to report about the choice: [`docs/dependencies.md`](docs/dependencies.md).

### Email

- Delivery must work with any standard SMTP provider, at least **QQ Mail, Gmail and Outlook**:
  TLS and STARTTLS, app passwords and QQ's authorization code, and OAuth2 (`docs/email.md`).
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
- A cookie or session read anywhere on a public page, even in a small Suspense hole, renders the
  whole page on every request. Tell visitors apart in `src/proxy.ts` instead.
- A route handler at the root of `src/app` needs a dot in its name (`favicon.ico`): the proxy
  gives every other path a language prefix.
- Build input ids with `useId()`, never from the field name: one page can hold two forms.
- The catch-all 404 page sets its own title and `instant = false`; `not-found.tsx` metadata
  doesn't stick on the client.
- A page-level `grid` column is `grid-cols-[minmax(0,1fr)]`: a plain column grows to its widest
  child (a tab row, a table), and the whole page scrolls sideways on a phone.
- An inline `<script>` from a client component is only for the server's HTML: switching language
  rebuilds the root in the browser, where React warns about it. See `theme-provider.tsx`.
- After a change, leave for a page showing that data with a full load (`<a>`), not a prefetched
  `<Link>`.
- A form that shows its result in place ("Check your inbox") clears it with
  `useResetWhenHidden()`, or a visitor coming back finds the last one. Links a sandboxed
  `<iframe>` opens in a new tab need `allow-popups-to-escape-sandbox`.
- Nothing appears only after hydration above something clickable: it moves the page under the
  person's tap. The server renders what most browsers will show.
- `useIsMobile()` never swaps elements under a Suspense boundary: hide with CSS, or phones fail
  hydration and rebuild the page.
- Auth modules other than `server.ts` load `lib/auth/extensions.ts` where they use it
  (`await import()`): importing it at the top can start a cycle that fails only `pnpm build`.
- A layout sends each page below it every Client Component its imports reach, rendered or not:
  public pages read `features/site-extensions.ts`, never `features/extensions.ts`.
- Job and instrumentation code never imports `@/i18n/navigation` (use `localizedPath()`) or
  `server-only` modules.
- Message keys never contain dots: next-intl treats them as nesting.
- `pnpm dev` not showing `globals.css`/`palettes.css` token changes: delete `.next/dev`, restart.
- Local database URLs use `127.0.0.1`, not `localhost` (which can resolve to IPv6 only).
- Each app on this computer gets its own port in `NEXT_PUBLIC_APP_URL`: `pnpm dev` starts there or
  stops, and local auth cookies are named after it.
- Jobs must be safe to repeat; bursty ones set `dedupeKey`. A queue's policy is fixed at creation.
- E2E: filter locators by `visible: true` and by run-unique data, use `exact: true` for names
  that prefix others, and wait for a Server Action's response when the URL doesn't change.
  They use their own database (`<name>_e2e`); a `pnpm dev` on their port is reused, so stop it.
  A test that needs more than the 60-second timeout is split, not given more time. Locally the
  configs run a quarter of the cores: more workers overload the machine and time tests out.
  A step on a `/zh` page sets the language for the rest of the test: put it last.

## Code conventions

- Comments explain _why_, not _what_. No dead code and no TODOs in committed code.
- Server code logs with `createLogger()` (`lib/logger.ts`), not `console`, so production logs
  stay one JSON object per line. An error the code can't handle is thrown, not only logged:
  requests and jobs report it (`docs/monitoring.md`).
- No `any` without a comment justifying it. No secrets in the repo; every variable goes in
  `src/lib/env/schema.ts` and `.env.example`, documented inline.
- Tailwind: semantic tokens (`bg-cta`, `bg-primary`, `shadow-card`), never raw palette colors
  (`bg-blue-600`) or hex. Variants via `cn()` + `class-variance-authority`.
- Keep the shadcn/ui license notice in `THIRD_PARTY_NOTICES.md` as long as its components are in
  `src/components/ui/`.

## Quality gates (a change is done when these pass)

- While developing: `pnpm check` (types, lint, format, unit tests) and the e2e specs of what
  changed (`pnpm test:e2e e2e/<area>.spec.ts`, needs `pnpm db:up`); shared code adds each area it
  reaches (README, "Testing"). `pnpm build` and every e2e suite only when asked (full test,
  release); CI (`ci.yml`) runs them on each push and PR, so a new required variable goes in its
  `env` too.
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
  which is gitignored. When it exists, read it before running commands.
- Skills are step-by-step procedures in `.agents/skills/<name>/SKILL.md`: when a task matches
  one's description, follow it. `new-feature` (an organization-owned feature), `add-plan-or-limit`,
  `add-language` (and any user-visible text), `add-job`, `add-billing-provider`, `visual-qa`
  (a browser pass over every page), and `launch-check` (pre-launch readiness check). A new skill
  names only files and `pnpm` scripts that exist; `scripts/__tests__/agent-instructions.test.mts`
  checks it.
- Commits, tags and pull requests are made as the repository's own git user (its configured
  `user.name` and `user.email`), with no AI attribution: no `Co-Authored-By` trailer naming an AI
  assistant and no "Generated with" line, in messages or descriptions.
- When merging a new Deftbeam version, follow `docs/updating.md` and the version's upgrade notes
  in `CHANGELOG.md`. Above all, once the project has migrations of its own, never take the kit's
  migration files: regenerate with `pnpm db:generate`, or the kit's migration is silently skipped.
