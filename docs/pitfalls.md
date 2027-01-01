# Pitfalls

Traps this codebase has already fallen into, each with how it shows up, why, and what to do. Read
the section for the area you're changing before you start; when you fix a bug that took more than
one attempt to understand, add it here. `AGENTS.md` carries the one-line version of each rule.

## Next.js 16

**A redirect from inside a `<Suspense>` boundary arrives late.**
Symptom: a page loads, the user starts typing, then it reloads to another page; e2e tests fail now
and then at the step after a redirect. Cause: once a page has started streaming, `redirect()` can
only be sent as a meta refresh, which the browser follows as a full reload when that part of the
stream arrives, seconds later on a busy server. Do: send users straight to where they'll end up
(the sign-up confirmation link opens `/organizations/new`, not `/dashboard`). Redirects inside
Suspense are fine as a fallback, not as the normal path.

**A cookie read on a public page makes the whole page render on every request.**
Symptom: the home and pricing pages served about 25–30 requests a second per app container, with
no database work at all; a page without request data served over 400. Cause: the header and the
"Get started" buttons read the session cookie inside `<Suspense>` to offer "Dashboard". Such a
page is only partly prerendered (`◐` in `next build`'s route list), and at request time Next.js
renders all of it again, not just the hole. Do: show everyone the same links, and tell signed-in
visitors apart in `src/proxy.ts`, which sends them from `/sign-in` and `/sign-up` into the app.
Check that public pages build as `○` (static) or keep only deliberate holes; after a build,
`.next/server/app/<locale>/<page>.meta` contains `postponed` for a page that renders per request.
The proxy can't tell an ended session from a live one, so the guards send that case to
`/sign-in?session=ended`, which the proxy leaves alone; without the marker the two would loop.

**A file route at the app's root gets a language prefix unless its name has a dot.**
Cause: `src/proxy.ts` runs on every path except API routes, Next.js internals and anything with a
dot in it (its `matcher`), and next-intl rewrites the rest to `/en/...`, where no such route exists.
So `/icon.svg`, `/favicon.ico` and `/apple-touch-icon.png` (route handlers in `src/app`) are
served, while a route named `/apple-icon` would answer 404. Do: give such routes a file name with
its extension, or put them under `src/app/api/`.

**Instant navigation: a page that reads the session needs a boundary of its own.**
Symptom: in `pnpm dev`, every signed-in page logs `Error: Route "/[locale]/dashboard": Next.js
encountered uncached data during prerendering or a navigation`, pointing at `getSession()`, and the
dev overlay counts an issue. Pages still work and production builds pass, because the check runs in
development only. Cause: Next.js checks that navigating to a page can show something at once. The
layout's own `<Suspense>` only covers the first load; on a navigation the layout stays and the new
page's session or database read waits without a boundary. A `loading.tsx`, turning off
`partialPrefetching` and `instant = false` on the layout didn't help. Do: wrap the page's content in
`<Suspense fallback={<PageSkeleton />}>` inside the page itself, as every page in `src/app` does
(the exported page renders the boundary; an async component inside does the work). A page with
nothing to show, such as a bare redirect, belongs in `next.config.ts` `redirects` instead.
Judge the skeleton in a production build: `pnpm dev` doesn't prefetch, so a click waits for the
route to compile and render and the skeleton never shows. Built, the prefetched page shows it at
once, for only as long as the data takes (a few milliseconds against a local database).

**Visited pages stay mounted, hidden.**
Symptom: a returning visitor finds a form disabled; a test locator matches two "Email" fields.
Cause: Next.js keeps earlier pages in an Activity boundary for back-navigation, with their React
state and DOM. Do: reset pending state before navigating away; use `navigateWithFullReload()`
when the user's context changes; in tests, filter locators with `{ visible: true }`. A form that
stays put and shows a result ("Check your inbox") keeps it too: someone who signed up, left and
came back to `/sign-up` found the last address instead of the form (2026-12-05). Call
`useResetWhenHidden()` (`src/features/auth/use-reset-when-hidden.ts`) when the result is set; it
clears it as the page is hidden.

**A link to a section of another page stopped at the top of it.**
Symptom: `/account#notifications` opened at the section the first time and at the top of the page on
every later visit; the address opened directly stayed at the top too, but only in a production build
(`pnpm dev` hid it). Cause: Next.js, and the browser on a full load, look for the section once, and a
page that reads the session shows its skeleton then, so there's no section yet and the jump is dropped.
Do: nothing per page: `ScrollToHash` (`src/components/scroll-to-hash.tsx`, in the root layout) waits for
the section, whatever page the link leads to. Reloads, back and forward are left to the browser.

**A link opened in a new tab from a sandboxed frame inherits the sandbox.**
Symptom: in the demo inbox, an email's link opened with Ctrl-click showed the app without styles
or scripts; a plain click worked, and a test with Playwright's Ctrl-click passed with or without
a fix. Cause: an `<iframe sandbox>` without `allow-popups-to-escape-sandbox` gives every tab it
opens its own restrictions. Do: add that token when links from the frame should open normal
pages. In a test, give the link `target="_blank"` and click it (Playwright's Ctrl-click doesn't
take Chrome's path), then check something only a working page has (`"next" in window`).

**Two fields with the same `name` on one page share an `id`.**
Symptom: a label points at the wrong input; Playwright fills the wrong field. Do: generate ids
with `useId()`, as `TextField` does; never build an `id` from the field name alone.

**A prefetched link can show data from before a change.**
Symptom: after a Server Action changes data, following a `<Link>` that was rendered before shows
the old state. Cause: links in the viewport are prefetched; a prefetch that lands after the
action's `refresh()` is reused. Do: when leaving a page that just changed shared state for one
that shows it (like returning from a billing portal), use a plain `<a>` (a full page load).

**`router.refresh()` right after `router.push()` re-renders the old route.**
Do: a push already fetches fresh data for dynamic pages. Refresh only when staying on the page.

**Stale route types break `typecheck` and `build`.**
Symptom: "Cannot find module ... page.js" after pages move. Cause: `next dev` leaves route types
in `.next/dev/types`, which nothing else refreshes. Do: nothing; `pnpm typecheck` and `pnpm build`
clear them first (`scripts/clear-dev-types.mjs`). Keep that step.

**A 404 page's title belongs on the page that calls `notFound()`.**
Symptom: an unknown address showed "Page not found" in the tab for a moment, then just the site
name; `pnpm dev` also logged "Could not validate `instant`" for every unknown address. Cause: the
server HTML took `generateMetadata` from `not-found.tsx`, but the client then applied the metadata
of the route that actually matched, the catch-all page, which had none; and Next.js's dev check
of instant navigation renders that page, which can only throw. Do: give the catch-all page
(`[...rest]/page.tsx`) its own `generateMetadata` and `instant = false`. A record's 404 inside a
real page keeps that page's title.

**"Encountered a script tag while rendering React component" after switching language.**
Symptom: the dev overlay shows this console error from `theme-provider.tsx` after choosing another
language from the menu (also on some 404 pages); it was twice dismissed as next-themes noise.
Cause: the language is the root layout's segment, so switching it on the client builds a new root
in the browser, and React warns whenever it creates a `<script>` there (it never runs). next-themes
renders its theme script inside its provider. Do: the provider passes `scriptProps` with
`type: "text/plain"` except while hydrating (`useSyncExternalStore`), so the server HTML keeps the
working script and client-built copies are inert data. Don't render inline scripts from client
components without the same care: `useIsHydrating()` (`src/hooks/use-is-hydrating.ts`) says when.

**A setting kept in the browser shows its default first, then jumps.**
Symptom: with the sidebar collapsed, every reload showed it open for half a second, then pushed the
page aside. Cause: the signed-in shell is prerendered, so the server doesn't know the cookie, and
React applies it only once it hydrates; a test of the final state passes. Do: a small inline
script inside the element sets its attributes before the first paint (`SavedStateScript` in
`src/components/ui/sidebar.tsx`), the element has `suppressHydrationWarning`, and the test looks at
every frame (`e2e/shell.spec.ts`), not only the last. React doesn't know what the script wrote:
after hydrating, write the current state once more, or a click made before that part hydrated leaves
it stuck.

**A grid column grows to its widest child.**
Symptom: on a phone the whole settings page scrolled sideways (720px wide on a 375px screen) and
cards were cut off, though the tab row itself was set to scroll. Cause: a grid item's minimum
width is its content's, so an implicit `grid` column became as wide as the longest tab row;
`overflow-x-auto` on the row never applied because the row was never narrower than its content.
Do: give page-level grids `grid-cols-[minmax(0,1fr)]` (or `min-w-0` on the item), then let wide
children scroll inside themselves.

**`pageWindow(page, total, size)` takes `page` first, `total` second.**
Symptom: switching a paginated list to a filter with 0 matching rows crashes the page with a
database error (`OFFSET must not be negative`). Cause: passing `(total, page, size)` makes `page`
0 and computes `offset = -size`. Do: always call `pageWindow(pageFrom(page), total, size)` and
test the 0-row filtered state.

**`lg:has-[nav]` matches any descendant `<nav>`, not just the sidebar.**
Symptom: adding `<Pagination>` (which renders `<nav>`) inside a standalone settings page collapsed
the whole page into a `12rem` left column. Cause: `:has(nav)` matched the pagination `<nav>` deep
inside the page. Do: scope layout selectors to direct children (`lg:has-[>nav]`).

**Instrumentation and jobs can't import page-only modules.**
Symptom: the build fails with "'next/root-params' can only be used inside the App Directory".
Cause: `src/i18n/navigation.ts` (and so `getPathname`) pulls in `next/root-params`; job code is
bundled into instrumentation. Do: in job code build paths with `localizedPath()` from
`src/i18n/paths.ts`; never import `@/i18n/navigation` there.

**A design-token change doesn't show in `pnpm dev`.**
Symptom: after editing the variables in `src/app/globals.css`, pages keep the old colors, even
after a reload and after saving the file again; the served stylesheet still holds the old values.
Cause: Turbopack's persistent development cache under `.next/dev` kept the compiled CSS. Do: stop
the dev server, delete `.next/dev`, start it again, and confirm with
`getComputedStyle(document.documentElement).getPropertyValue("--primary")` before judging the
change by eye.

**A slot component that calls `requireOrg()` can loop.**
Symptom: dozens of e2e tests time out; pages for people without an organization reload again and
again. Cause: a banner listed in `features/extensions.ts` renders on pages under `(setup)` too,
where there is no active organization, and `requireOrg()` redirects those to
`/organizations/new`, which renders the banner again. Do: a slot component reads the session
with `getSession()`, looks up only what it needs, and renders nothing when it doesn't apply, as
`DeletionBanner` does. Guards that redirect belong to layouts and pages.

**`@/` in a file `next.config.ts` loads fails the build.**
Symptom: `pnpm build` and `pnpm typecheck` (its `next typegen` step) stop with "Unexpected error
while generating route types ... Cannot find module './src/...'", while `tsc`, `pnpm dev` and the
unit tests pass. Cause: `next.config.ts` imports the env schema, which imports billing's price IDs
and the plans; Next's config loader doesn't resolve the `@/` alias the rest of the app uses. Do:
in `src/lib/env/` and everything it imports (`src/lib/billing/internal/price-ids.ts`,
`src/lib/billing/plans.ts`), import with relative paths, and run `pnpm typecheck` (not just `tsc`)
after adding an import there.

**An empty blog or changelog folder fails the build.**
Symptom: `pnpm build` stops with `Module not found: Can't resolve '@/content/blog/' <dynamic> '/'
<dynamic> '.mdx'` (or `changelog`), while `pnpm dev` and `pnpm check` pass. Cause:
`src/features/blog/posts.ts` and `src/features/changelog/entries.ts` import posts with a template
path, which Turbopack resolves against the files that exist; with no `.mdx` left, there is
nothing to resolve. Do: keep at least one file in each folder (the English draft example is left
out of production), or remove the blog or changelog as `docs/blog.md` and `docs/changelog.md`
say.

**Every page downloads code it never shows.**
Symptom: Lighthouse reports unused JavaScript on public pages, and their chunks hold signed-in
pages' components or zod. Cause: Turbopack sends a layout every Client Component reachable from the
files it imports, rendered or not; the root layout and the marketing header read
`features/extensions.ts`, which imports every slot's components. Making one of those imports
dynamic (`await import("zod")`) only re-chunked it and grew the unused total. Do: a file a layout
imports imports only what that layout shows (`features/site-extensions.ts` for every page and the
public site), and constants a shared component needs live apart from the zod schemas
(`features/auth/password-length.ts`). A `<Link>` prefetches the page it points to, so a form a
public page links to counts too: the sign-in and sign-up forms load their schemas from event
handlers (a field's focus, the submit), which keeps them out of the page's JavaScript, unlike an
import the page runs while loading.

**A screen-size check that changes the markup fails hydration on phones.**
Symptom: on a phone (or Lighthouse's mobile run), every signed-in page logs "Hydration failed"
(React error #418 in a production build) inside the sidebar, and the page's main heading paints
seconds late: React drops the server's HTML and builds that part again in the browser. Desktop
is fine, and the dev overlay shows it only at phone width. Cause: `useIsMobile()` is false while
the page hydrates and turns true right after; the sidebar swapped its desktop markup for the
phone drawer on that value while the sidebar's own Suspense boundary was still hydrating, so the
boundary hydrated against different markup. Do: a component under a Suspense boundary renders
the same elements whatever the screen size, hiding with CSS (`hidden md:block`), and adds only
what renders nothing until used (the closed drawer) when `useIsMobile()` is true.

## Languages (next-intl)

**Dots in a message key mean nesting.**
Symptom: the page shows a raw key instead of its text. Cause: next-intl reads `user.banned` as
`user` → `banned`. Do: message keys are camelCase words (`userBanned`); map dotted identifiers
(event names, statuses) to keys with a typed table.

## Database and local setup

**`localhost` can resolve only to IPv6.**
Symptom: `pnpm db:migrate` stops at "applying migrations" with no message, or the database times
out, on one machine but not another. Cause: Node resolves `localhost` to `::1` only, which
Docker's Postgres port doesn't answer; `127.0.0.1` works. Do: use `127.0.0.1` in local URLs
(`.env.example` does); `pnpm dev:setup` switches an old `.env`, `pnpm dev:doctor` reports it.

**Two apps on localhost share cookies, and `next dev` changes port by itself.**
Symptom: with two apps running (two copies of the kit, or this and another project), signing in
to one signs the other out, or sign-in fails with `[Better Auth]: Invalid origin:
http://localhost:3001`. Cause: browsers keep cookies per host, not per port; and plain `next dev`
moves to the next free port when 3000 is taken, while `NEXT_PUBLIC_APP_URL` still says 3000, so
Better Auth refuses the request's origin. Do: give each app its own port in its
`NEXT_PUBLIC_APP_URL`. `pnpm dev` (`scripts/dev.mjs`) starts on that port and stops if it's taken;
local auth cookies are named after the port (`src/lib/auth/internal/cookie-prefix.ts`).

**drizzle-kit picks its driver from what's installed, and hides its errors.**
Since pg-boss brought in `pg`, drizzle-kit uses `pg` rather than `postgres`. A connection
problem then fails silently. Do: when `pnpm db:migrate` fails without a message, check the
connection first (`pnpm dev:doctor`).

## Background jobs

**A queue processes one job per poll unless told otherwise.**
Symptom: a burst of jobs (an email retry per failed send during a provider outage) runs about
two seconds apart, and work lags by minutes. Do: the runner fetches batches of 10 and keeps going while batches are full;
jobs that read the latest state when they run set `dedupeKey`, so one waiting job covers a burst.

**A queue's policy is fixed when it's first created.**
Do: add `dedupeKey` to new jobs, not to an existing queue; changing it later means deleting the
queue (and its waiting jobs) first.

**Job code runs outside Next.js.**
Symptom: "This module cannot be imported from a Client Component module" or an `env` that's
undefined, in `pnpm jobs:work`. Do: use the `env`, `db` and `enqueue` the job gets; never import
`server-only` modules (`@/lib/env`, `@/lib/db`, `@/lib/auth/*`) from job code.

**A job can run more than once.**
A worker can stop halfway; pg-boss then retries. Do: check whether the work is done before doing
it, or make doing it twice harmless (the daily cleanup only deletes rows that are already
expired, so a second run finds nothing).

## Auth

**Importing `lib/auth/extensions.ts` from another auth module can break the build.**
Symptom: `pnpm build` fails with "Cannot access '…' before initialization" while collecting a
route's configuration, though type checks and unit tests pass. Cause: `server.ts` reads the
extension lists when it loads; a module it imports that imports the lists itself starts a cycle
in which `server.ts` runs before the lists exist. It shows only once an extension imports
something that leads back to `server.ts`, so it can pass in one project and fail in another,
or start failing when a page stops loading `server.ts` first by chance (`/sign-in` did through
`providers.ts` once the root layout no longer imported `features/extensions.ts`).
Do: in auth modules other than `server.ts`, load the lists where they're used
(`await import("./extensions")`), as `withheldPermissions()` in `organization.ts` and
`socialButtons()` in `providers.ts` do, or take them from `server.ts` as an argument
(`builtInSocialProviders()`).

**A refusal in a Better Auth `before…` hook can come after the endpoint has changed things.**
Symptom: deleting an organization was refused with a clear message, yet the next page was
`/organizations/new`, the organization still listed there. Cause: Better Auth's
`/organization/delete` sets the session's active organization to null before it calls
`beforeDeleteOrganization`, so throwing there leaves the session pointing nowhere and
`requireOrg()` redirects. (This kit closes that endpoint in `disabledPaths`, in favor of the
30-day deletion.) Do: a refusal that
must leave everything as it was goes in `hooks.before`, matched on the endpoint's path, as
`checkMemberRequest()` (`lib/auth/internal/member-rules.ts`) does for roles; read the endpoint's code in
`node_modules/better-auth` before relying on one of its `before…` hooks to refuse cleanly.

## Billing

**A per-member quantity must not be set from a request.**
Several membership changes can race. Do: if you add quantity syncing, do it in a job that counts
members when it runs (with a `dedupeKey`), and let the provider's webhook store the result.

**A trial is once per organization.**
Do: decide with `trialDaysFor()`; any past subscription, even a canceled one, rules out another. The
days left of a plan given by hand are free days too, but never past the day it ends.

**A raw `sql` expression can't take a `Date`, and Postgres keeps finer times than JavaScript.**
Symptom: a query comparing ``sql`date_trunc(...)` `` (or any raw expression) with a `Date` fails
with "The "string" argument must be of type string ... Received an instance of Date"; or a "newer
than the newest one seen" query keeps returning that same newest row. Cause: Drizzle converts a
`Date` only when it's compared with a column it knows the type of; a raw expression has none, so
the driver gets the object. And `timestamptz` keeps microseconds while a JavaScript `Date` (and
`toISOString()`) keeps milliseconds, so the stored time is a little later than the one the
browser was given back. Do: send the time as text with a cast (``sql`${date.toISOString()}::timestamptz` ``),
and compare at the millisecond (``sql`date_trunc('milliseconds', ${table.createdAt})` ``).

**A kit test that expects the default prices fails in every copy that sets its own.**
Symptom: `pnpm check` fails after editing `src/config/plans.ts` (a price, a limit, `CURRENCY`),
in tests of code nobody touched. Cause: the tests expected `19000`, `"usd"` or the free plan's
three projects. Do: a test of billing code builds the plans it needs (`{ ...PLANS.free, limits:
{ ...PLANS.free.limits, projects: 3 } }`), passes the currency, or mocks `config/plans` with its
own amounts, as `src/lib/billing/stripe/__tests__/setup.test.ts` does for both settings files.

## End-to-end tests

**A page's markup change breaks other areas' tests, which the targeted gates don't run.**
Symptom: weeks later, specs of other features fail on a page they only pass through: "element(s)
not found" for a `list` that is now a `table`, a text match on what is now a `title` attribute,
or a row that is now behind a tab. Cause: the change ran only its own area's spec, and other
specs read the same page (a list checked after an action, a detail page opened from it).
Do: before changing what a page renders (its roles, names, where text sits, tabs), search `e2e/`
for its accessible names and its address (`grep -rn '"Members"\|/settings/members' e2e`) and run
every spec that turns up; a table's rows are `getByRole("row")`, and a row's text starts with its
first cell.

**A phone layout that fits on your machine can be too wide on CI.**
Symptom: the phone-width check (`scrollWidth` at most 375) passes locally and fails on CI by a
dozen pixels, often in one language only. Cause: a header row with a few pixels to spare, and a Linux runner
that sets the same text wider than Windows or macOS do; a longer translation has more to lose.
Do: give each row of fixed-width items one part that may shrink (`min-w-0` with `truncate`, as
the header's product name has) instead of counting pixels, and let a test try longer content
(`e2e/blog.spec.ts` swaps in a long name).

**Opening a page in another language changes the language of the rest of the test.**
Symptom: after a step on `/zh/...`, the next `page.goto("/pricing")` shows Chinese and an English
locator times out. Cause: a visit to a prefixed page sets the language cookie, and the proxy then
sends unprefixed addresses to that language. Do: put another language's steps last in a test, or
in a test of their own (each test gets a fresh browser context).

**A `.env` set up for the public demo turned the tests' server into one.**
Symptom: nearly every test times out waiting for the sign-up form's "Name" field, while the
demo's own tests pass. Cause: `DEMO_MODE=true` in `.env` (to try `/demo` locally) reached the
server Playwright builds, and in demo mode sign-up offers a sandbox instead of the form. Do: each
Playwright config sets `DEMO_MODE` for its server in `webServer.env`, which wins over `.env`; a
new config does the same.

**A sign-up email "never arrives" in a long-used checkout.**
Symptom: `latestEmailLink` times out after 10 seconds waiting for "Confirm your email", now and
then and always in a test that signs several people up at once, while the email is in
`.outbox/`, written seconds before the timeout. Cause: `.outbox/` keeps every email of every run
(18,000 files, 200 MB after three weeks here), and each poll read and parsed all of them; under
a full run one poll took seconds. Do: `e2e/support/outbox.ts` reads only the emails sent since
its test worker started, telling them apart by file name (`outboxStamp()`) without opening the
rest, parses each once (they never change) and keeps it without its HTML. A test waits only for
emails it sent itself; deleting `.outbox/` still frees the disk.

**The browsers and the server share one machine's CPU.**
Symptom: in a full run, a different long test times out each time, and every one passes alone.
More with tracing on. Cause: each test keeps more than one core busy (its browser, plus the server and
Postgres working for it), so Playwright's default of half the logical cores overloads the
machine. Measured on 16 logical cores: 8 workers took 5.0-5.4 minutes with 2-3 timeouts per run,
while the server still answered a prerendered page in 350 ms (1 s at the 99th percentile); 4
workers took 4.5 minutes, with nothing failing and no test over 30 seconds. Do: the configs run
a quarter of the logical cores locally (`workers` in `playwright.config.ts`); raising
`UV_THREADPOOL_SIZE` or the timeouts doesn't help. Assertions still wait 10 seconds. CI asks for
2 workers: a private repository's runners have 2 cores, where the default ran the whole suite on
one worker. If CI runs start timing out a different test each time, go back to 1 there.

**A click right after a page loads does nothing, now and then.**
Symptom: a test clicks a link on a page it just opened (`acceptAsNewUser` clicking "Sign up"),
and the URL doesn't change for 10 seconds; it passes on a rerun, more often fails under load.
Cause: something on the page appeared only after hydration, above the link, and pushed it down
between Playwright measuring the link and clicking it; the click landed beside it. Pro's passkey
button did this (`useSupportsPasskeys` was false on the server): with the CPU at a quarter
speed, 15-18 of 25 early clicks were lost. Real people on slow phones tap beside it the same
way. Do: render on the server what most browsers will show (a `useSyncExternalStore` server
snapshot that matches the common case), or reserve the space. To find it: log the click's
`event.target` and the link's position in a capture-phase listener, as the test of a lost click.

**Long journeys outgrow the 30-second test timeout under parallel load.**
Symptom: in a full run the same few long tests (sign up, subscribe, then the feature) fail with
"Test timeout of 30000ms exceeded" at a different step each time, while `/api/health` stays fast
and every one passes when rerun alone. Cause: such a test makes dozens of navigations; at 8
workers each takes a little longer, and the sum passes 30 seconds, Playwright's default for a
whole test. Do: tests get 60 seconds (`timeout` in `playwright.config.ts`); a journey longer than
that is split, not given more.

**Data from earlier runs stays in the database.**
Symptom: a locator matches entries from yesterday's run (organization names, project titles).
Do: filter by something unique to this run, such as the email from `uniqueEmail()`.

**Playwright matches names as substrings by default.**
Symptom: "Simulate the trial ending" also matches "Simulate the trial ending in 2 days".
Do: pass `exact: true` when one button's name starts another's.

**The tests once shared the development database.**
Symptom: the development app's member and staff lists fill with accounts like
`chargeback-…@example.com`; with `pnpm dev` running, tests that wait for queued work (an email
retry, a reminder) fail now and then and pass alone. Cause: the test server read `DATABASE_URL`
from `.env`, the database `pnpm dev` uses, so every run left its records there and the dev
server's job runner could take a job the tests queued. Do: nothing: the Playwright configs now
use a database of their own, the configured name with `_e2e` added, created and migrated by
`scripts/e2e-database.mjs` (`e2e/support/database.ts`; `E2E_DATABASE_URL` names another), and
created again when it holds migrations the checkout doesn't have (another branch's). It keeps
earlier runs' records, as a real database would: find a test's own rows by its run-unique data,
and expect a list to run past its first page. A
server already on the tests' port stops the run ("is already used"), since a `pnpm dev` there would
be tested with its own database: stop it, or run the tests on another `PORT`. Don't set
`reuseExistingServer: true`, which its message suggests.

**A test that fails once and passes alone has still failed.**
Symptom: one test fails in a full run, then passes when run by itself, and gets called flaky.
Cause: almost always a race, in the test (a locator matching an older copy, a shared email) or in
the app (two requests, a job taking the test's work), that only shows under load. Do: record it
like any failure, read its trace for what was different under load, and fix the race; a rerun
that passes is not the fix. The outbox helper reading every email on each poll was found this
way.

**A Server Action that stays on the same URL gives no URL to wait for.**
Do: wait for its POST response (`page.waitForResponse`) before the next step, as the billing tests'
`inPortal()` does.

## Dependencies

**The newest release can be refused.**
pnpm's supply-chain settings (`pnpm-workspace.yaml`) reject versions published in the last 7 days
(`minimumReleaseAge`). Do: install the previous version and pin it exactly; never add an exclusion
to get the newest one. `ERR_PNPM_TRUST_DOWNGRADE` is the other setting: an old version published
before its package had provenance. Check who published it and when before adding it to
`trustPolicyExclude`, with the date you checked.

## Documentation

**Prettier can turn a wrapped command into a list or HTML.**
Symptom: `pnpm format:check` fails, or a docs page shows a stray bullet or a missing line. Cause:
Prettier rewraps Markdown paragraphs; an inline command that wraps so a line starts with `--`,
`-`, `+`, `<` or `1.` is read as a list item or HTML. Do: put commands longer than a short phrase
in a fenced block, and reword so a line never starts with one of those.
