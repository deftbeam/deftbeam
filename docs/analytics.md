# Product analytics

Counts how people find your product, sign up and use it, so you can see where they drop off. Off
by default (`ANALYTICS_PROVIDER=none`): nothing is collected until you choose a service.

It keeps data to a minimum: it sets no cookies and stores nothing else in the browser, loads no
script from another site, and sends the analytics service no names, email addresses or content, and
nothing about people who opt out or whose browser asks not to be tracked.

**You may still need visitors' consent, depending on where you and your visitors are.** In the EU in
particular, regulators' guidance (EDPB guidelines 2/2023) puts a page's own script reporting the
visit, as the page views here do, under the ePrivacy Directive's consent rule even without cookies,
and says that counting people by IP address can fall under it too. Exemptions differ by country.
Nothing here asks for consent, so check the rules that apply to you before you turn analytics on.
You can also leave page views out ("Without page views", below).

The privacy page (`src/app/[locale]/(marketing)/privacy`) is a placeholder until you write yours;
it should say that you use analytics and which service.

## Turning it on

1. Create a PostHog project (cloud, US or EU, or your own instance) and copy its project API key
   from the project settings.
2. Set `ANALYTICS_PROVIDER=posthog`, `POSTHOG_KEY` and, for the EU cloud or your own instance,
   `POSTHOG_HOST` (`.env.example`).
3. In PostHog, under Settings > Project, consider "Discard client IP data": events come from your
   server, so the address PostHog sees is the server's, not the visitor's.
4. `pnpm dev:doctor` shows where events go.

To see what would be sent without an account, set `ANALYTICS_PROVIDER=console`: each event goes
to the server's log instead.

## Without page views

`ANALYTICS_PAGE_VIEWS=false` stops browsers from reporting the pages they show, for every visitor.
The events your server records (everything but `$pageview` in the table below) are still sent, so
you see sign-ups and use of the product, but not which pages people came through. Privacy rules can
still apply to those events: they're about a person, by user ID.

Build the app again after changing it. Pages built while it was on keep reporting until then, and
the app drops what they send.

## With Docker

Public pages are built in advance, so the image has to be built with the same `ANALYTICS_PROVIDER`
and `ANALYTICS_PAGE_VIEWS` it runs with. Both Compose files pass them on from your settings: deploy
again with `--build` after changing either. Building an image by hand or in CI, pass them yourself:

```bash
docker build --build-arg NEXT_PUBLIC_APP_URL=https://app.yourdomain.com \
  --build-arg ANALYTICS_PROVIDER=posthog -t yourapp .
```

Add `--build-arg ANALYTICS_PAGE_VIEWS=false` if you set it: without it, browsers keep reporting visits
to public pages, and the app drops them. An image built without `ANALYTICS_PROVIDER` counts no visits
to the home page, pricing and other public pages.

`POSTHOG_KEY` is read when the container starts; never pass it to the build.

## What's sent

| Event                  | When                                | Who it's about                                         | Properties           |
| ---------------------- | ----------------------------------- | ------------------------------------------------------ | -------------------- |
| `$pageview`            | Every page shown, client-side too   | The user, or a signed-out visitor's daily anonymous ID | Path, referring site |
| `signed_up`            | An account is created (any method)  | The user                                               | None                 |
| `organization_created` | Someone creates an organization     | The user, with the organization                        | None                 |
| `invitation_accepted`  | Someone joins through an invitation | The user, with the organization                        | Role                 |
| `project_created`      | A project is created                | The user, with the organization                        | None                 |
| `subscription_changed` | The billing webhook changes a plan  | The organization                                       | Plan, status         |

- **People** are identified by their user ID only. Signed-out visitors get an ID that changes every
  day: a hash of their address and browser with a secret daily salt, so the same visitor counts
  once a day and nothing is stored on their device. PostHog makes no person profile for them.
- **Organizations** are PostHog groups (group type `organization`), keyed by their ID, with their
  creation date and plan, so activation and retention can be read per organization. Group
  analytics is a paid PostHog feature; without it the events still arrive.
- **Never sent:** names, email addresses, IP addresses, anything typed into the product, query
  strings (which can hold tokens, like a password reset link) and the full referrer (only its
  domain). `src/lib/analytics/privacy.ts` drops any property whose name suggests personal data,
  and its unit tests check that.
- **Where it can't be sent:** people who untick "Include my usage" in their account settings, and
  browsers sending Do Not Track or Global Privacy Control. A plan change from the billing webhook
  has no person behind it, so it's sent for the organization (as `organization:<id>`).

## How it works

- `src/lib/analytics/` is the only code that talks to an analytics service (`index.ts` picks it
  from `ANALYTICS_PROVIDER`; `posthog.ts` uses PostHog's capture API over `fetch`, no SDK).
- Product events come from the recorded events (`analyticsListener`, listed in
  `src/lib/events/listeners.ts`) and two auth hooks (`analyticsAuthExtension`, in
  `src/lib/auth/extensions.ts`). They're sent after the response, so analytics never slows a
  request down or fails it; a service that's down is logged and skipped.
- Page views: `PageViews` (listed in `everyPage` in `src/features/site-extensions.ts`) posts each path
  to the app's own `/api/analytics`, which sends it on. Same origin only, small bodies, rate
  limited per address. Nothing loads from PostHog, so the Content Security Policy is unchanged and
  ad blockers don't drop events.
- The opt-out is a row in `analytics_opt_out` (`src/lib/db/analytics-schema.ts`); the section on
  `/account` (listed in `accountSections`) shows only while analytics is on.

## Cloudflare Web Analytics (load times of real visitors)

Product events say what visitors do; how fast the pages are for them is another question. When
the site is behind Cloudflare, turn on Web Analytics in its dashboard (automatic setup injects a
small beacon into every page) and set `CLOUDFLARE_WEB_ANALYTICS=true`, which lets the beacon
through the Content Security Policy (`src/lib/analytics/csp.ts`). Its dashboard then shows each
page's load time and Core Web Vitals (LCP, INP, CLS) from real visitors' browsers, by country
and device, without cookies. Left `false` while the beacon is injected, every page logs a blocked
script and nothing is measured.

## Adding an event

Most product actions already record an event (`recordEvent()`); forward one more by adding a
`case` to `analyticsListener` in `src/lib/analytics/server.ts`, with an event name in snake_case
and only the properties you need. For something that isn't a recorded event, call
`trackProductEvent()` from the same file after the write. Add it to the table above.

## Adding another service

Add a file next to `posthog.ts` that sends one `AnalyticsEvent`, a value for `ANALYTICS_PROVIDER`
in `src/lib/analytics/env.ts` with its variables, and a branch in `track()` in `index.ts`.
Plausible and Umami count page views well but have no groups; a product-analytics service like
PostHog or Mixpanel also covers activation by organization.

## Removing it

Leave `ANALYTICS_PROVIDER=none` and nothing is collected or shown. To take the code out, delete
`src/lib/analytics/`, `src/features/analytics/`, `src/app/api/analytics/`,
`src/lib/db/analytics-schema.ts`, `scripts/doctor/analytics.mts`, the `analytics` message files,
and their lines in the lists named above, `src/lib/env/schema.ts`, `src/lib/db/schema.ts`,
`src/i18n/messages.ts` and `scripts/doctor/modules.mts`; then `pnpm db:generate` drops the table.
