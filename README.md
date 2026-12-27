# Deftbeam

An open-source Next.js SaaS starter kit. Sign-in, teams, subscription billing, transactional
email and a dashboard work out of the box, so you can start on the part of your product only you
can build.

- **Auth**: email and password with verification and password reset, magic links, and sign-in
  with Google or GitHub (Better Auth)
- **Organizations**: owners, admins, billing managers, members and viewers, email invitations, organization switcher
- **Billing**: Free, Pro and Business plans, monthly and yearly, through Stripe (Checkout and
  Customer Portal) or a built-in local test provider; plan limits enforced on the server, signed
  and idempotent webhooks
- **Email**: React Email templates sent through any SMTP server (Gmail, Outlook,
  Microsoft 365, QQ Mail and others, with password or OAuth2 login) or Resend; failed sends are retried
- **Background jobs**: a job queue in your PostgreSQL database (pg-boss), run by the app server,
  a worker container or Vercel Cron, with email retries and a daily cleanup built in
- **Product shell**: responsive sidebar, dashboard, account settings (profile, password, account
  deletion) and organization settings, dark mode, and an example feature ("Projects") that shows
  the pattern to copy
- **Marketing**: landing page, pricing page, a blog (MDX posts in every language, RSS),
  legal page templates, sitemap, robots, share image
- **Languages**: English and Simplified Chinese throughout, including emails; each user's
  language is saved, and adding a language is a translated messages file (next-intl)
- **Quality**: TypeScript strict mode, a validated environment, unit tests (Vitest) and
  end-to-end tests (Playwright), including the full billing flow, run on GitHub Actions

Built with Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Better Auth, Drizzle ORM,
PostgreSQL, pg-boss, Stripe, Nodemailer, Resend, React Email and next-intl.

## Deploy your own copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdeftbeam%2Fdeftbeam&project-name=deftbeam&repository-name=deftbeam&env=BETTER_AUTH_SECRET%2CCRON_SECRET%2CRESEND_API_KEY%2CEMAIL_FROM%2CEMAIL_TRANSPORT%2CBILLING_PROVIDER%2CJOBS_RUNNER&envDefaults=%7B%22EMAIL_FROM%22%3A%22Deftbeam%20%3Conboarding%40resend.dev%3E%22%2C%22EMAIL_TRANSPORT%22%3A%22resend%22%2C%22BILLING_PROVIDER%22%3A%22none%22%2C%22JOBS_RUNNER%22%3A%22cron%22%7D&envDescription=Two%20secrets%20you%20generate%20%28openssl%20rand%20-base64%2032%29%20and%20a%20Resend%20API%20key.%20The%20rest%20can%20stay%20as%20they%20are.&envLink=https%3A%2F%2Fgithub.com%2Fdeftbeam%2Fdeftbeam%2Fblob%2Fmain%2Fdocs%2Fdeployment.md%23deploy-in-five-minutes&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button copies this repository to your GitHub account and deploys it on Vercel with a
Postgres database (Neon), in about five minutes. It asks for two secrets you generate and a
[Resend](https://resend.com) API key; billing starts switched off, with everyone on the Free plan,
until you connect Stripe. What it sets up and what to do next:
[Deploy in five minutes](docs/deployment.md#deploy-in-five-minutes). To work on the code, start
with the quick start below.

## Quick start

You need [Node.js](https://nodejs.org) 22.12+, 24 or 26+, [pnpm](https://pnpm.io) 12
(`npm install -g pnpm@12` installs it) and [Docker](https://www.docker.com/products/docker-desktop/) running.

```bash
pnpm install
pnpm dev:setup
pnpm dev
```

`pnpm dev:setup` creates `.env` with a generated secret, starts PostgreSQL in Docker (or uses the
PostgreSQL server in `DATABASE_URL`, if it's already reachable), applies the database migrations
and adds demo accounts. It's safe to run again.

Open http://localhost:3000 and sign in as **demo@example.com** / **demo-password** (the owner of
"Demo Organization"), or create your own account. To see the app as each role, sign in as
`admin@`, `billing@`, `member@` or `viewer@example.com` with the same password: `pnpm db:seed`
adds them, locally only. No external accounts are needed to try everything:

- **Volume data:** the seed also fills the database the way a busy production one looks, so
  paging, filters, long lists and empty states show up while you build, not after launch.
  Switch to **Northwind Labs** (65 members in every role, 250 projects, 35 invitations, some
  expired, and 150 notifications for demo@) or **Empty Studio** (nothing in it); 220 other
  customer organizations hold rows you should never see. Everyone in it signs in with the same
  password (addresses end in `@volume.example.com`). It's deterministic and safe to rerun;
  `pnpm db:seed --minimal` adds only the demo accounts. `pnpm dev --seed` (or `pnpm dev:seed`) runs
  it before starting the dev server, and `DEV_SEED=full` in `.env` does so on any start that finds
  a database without the data. It refuses a `DATABASE_URL` on another computer unless you add
  `--remote-database`: the accounts have a published password. Northwind Labs is on the Free plan, so
  it's over its limits, like an organization that downgraded: subscribe it in Settings > Billing
  to create more.

- **Emails** (confirmation, password reset, magic links, invitations) are written to `.outbox/`
  and their links are printed in the terminal running `pnpm dev`.
- **Billing** uses a built-in test checkout and customer portal (`BILLING_PROVIDER=local`): in
  Settings > Billing you can subscribe, switch plans, cancel and simulate a failed payment.

When you're ready for real payments and email, see [docs/billing.md](docs/billing.md) and
[docs/email.md](docs/email.md).

### Troubleshooting

Start with `pnpm dev:doctor`: it checks Node.js, pnpm, `.env`, the database and its migrations,
and the test browser, and prints how to fix each problem. For email, `pnpm email:test
you@example.com` sends a test email with your settings and explains why sending fails.

**`pnpm db:migrate` fails with no message, or the database times out**: on some machines
`localhost` resolves only to the IPv6 address `::1`, which Docker's Postgres port doesn't answer.
Use `127.0.0.1` instead of `localhost` in `DATABASE_URL` in `.env` (the default in
`.env.example`); `pnpm dev:setup` changes it for you when it detects this, and `pnpm dev:doctor`
reports it.

**`packages field missing or empty`, `Unsupported engine`, or `This project needs Node.js`**:
the terminal is running an older Node.js or pnpm than this project needs. Check:

```bash
node -v
```

```bash
pnpm -v
```

You need Node.js 22.12+, 24 or 26+ (`engines` in `package.json`) and pnpm 12 (the
version pinned there). Install a current Node.js LTS, run `npm install -g pnpm@12`, then open a
**new** terminal. If npm says the file already exists, Corepack put a `pnpm` there: run
`corepack disable pnpm`, then install again. On Node.js 22 and 24 `corepack enable` works too;
Node.js 25 and later don't include Corepack. IDE terminals (VS Code, JetBrains) keep the PATH they
started with, so restart the IDE after installing Node.js.

**`Docker isn't running`**: start Docker Desktop and run `pnpm dev:setup` again. Or, to use a
PostgreSQL server you already have, set `DATABASE_URL` in `.env` (copy `.env.example` if there's none
yet); setup then skips Docker.

**Port 5432 is already in use**: another PostgreSQL is running. Stop it, or set a different
`POSTGRES_PORT` in `.env` (copy `.env.example` if there's none yet) and the same port in
`DATABASE_URL`.

**Port 3000 is already in use**: `pnpm dev` runs on the port of `NEXT_PUBLIC_APP_URL` and stops when
it's taken, since signing in only works at that address. Change the port there.

**Another app on this computer**, such as a second copy of this one: give each its own four values in
`.env`, or both use one database. They are `NEXT_PUBLIC_APP_URL` (`http://localhost:3001`, ...),
`POSTGRES_PORT` with the same port in `DATABASE_URL`, and `COMPOSE_PROJECT_NAME`. A copy's first
`pnpm dev:setup` stops and says so when it finds another app's tables. Their sign-ins stay apart,
because local session cookies are named after the port.

**On a deployed app** (a plan that doesn't change after paying, missing emails, refused sign-ins, jobs
that don't run): see [When something doesn't work](docs/deployment.md#when-something-doesnt-work).

## Project structure

```
src/
├─ app/                  routes only; pages stay thin
│  ├─ [locale]/          every page, once per language (/pricing, /zh/pricing):
│  │  ├─ (marketing)/    landing, pricing, terms, privacy
│  │  ├─ (auth)/         sign-in, sign-up, password reset
│  │  ├─ (setup)/        create or pick an organization, accept an invitation, /account
│  │  ├─ (app)/          the product: dashboard, projects, settings (needs an organization)
│  │  └─ billing/local/  test checkout and portal for BILLING_PROVIDER=local
│  └─ api/               auth endpoints, billing webhook, health check, jobs cron route
├─ features/<name>/      product logic: actions.ts, queries.ts, components/
├─ components/ui/        shadcn/ui components (yours to edit)
├─ config/              yours first: site.ts (name), theme.ts (look), plans.ts, navigation.ts
├─ i18n/                 languages, and messages/<language>/core.json with every text
└─ lib/
   ├─ auth/              Better Auth setup, session and organization helpers
   ├─ billing/           entitlements, Stripe and local providers, webhooks
   ├─ db/                Drizzle schema and client
   ├─ email/             sending and templates
   ├─ jobs/              background jobs: the queue, email retries, daily cleanup
   ├─ events/            recordEvent(): what happened, for an activity log or webhooks you add
   ├─ notifications/     notify(): in-app notifications and emails, per-person preferences
   └─ env/schema.ts      every environment variable, validated at startup
drizzle/                 SQL migrations
e2e/                     Playwright tests
scripts/                 setup, doctor, seed, email, worker and migration scripts
docs/                    one page per area
```

Each vendor is imported in exactly one folder (`lib/auth`, `lib/billing`, `lib/email`,
`lib/jobs`), so replacing one doesn't ripple through the app.

## Scripts

| Script                          | What it does                                                      |
| ------------------------------- | ----------------------------------------------------------------- |
| `pnpm dev:setup`                | One-time local setup (see Quick start)                            |
| `pnpm dev:doctor`               | Check the local setup and explain how to fix each problem         |
| `pnpm dev`                      | Start the dev server                                              |
| `pnpm build`, `pnpm start`      | Production build, and serve it                                    |
| `pnpm check`                    | Typecheck, lint, format check and unit tests                      |
| `pnpm test`                     | Unit tests (Vitest)                                               |
| `pnpm test:e2e`                 | End-to-end tests (Playwright; builds the app, needs the database) |
| `pnpm format`                   | Format every file with Prettier                                   |
| `pnpm db:up`, `db:down`         | Start local PostgreSQL, or stop all Docker services               |
| `pnpm docker:up`, `docker:down` | Run or stop the whole app in Docker (docs/deployment.md)          |
| `pnpm db:generate`              | Write a migration from schema changes                             |
| `pnpm db:migrate`               | Apply pending migrations                                          |
| `pnpm db:migrate:deploy`        | Apply migrations in production (what the `migrate` image runs)    |
| `pnpm db:seed [--minimal]`      | Add demo accounts per role and volume data (local only)           |
| `pnpm db:studio`                | Browse the database in Drizzle Studio                             |
| `pnpm auth:generate`            | Regenerate the auth tables after changing auth plugins            |
| `pnpm email:test <to>`          | Send a test email with the configured transport                   |
| `pnpm email:oauth <provider>`   | Get the OAuth2 refresh token for Gmail or Microsoft               |
| `pnpm jobs:work`                | Process background jobs in their own process (`JOBS_RUNNER`)      |

## Make it yours

Where each change goes. "Whose" says what an update does to the file
([docs/updating.md](docs/updating.md#which-files-are-whose)): yours are left alone, shared ones
may conflict (keep both sides), kit code takes updates as they are.

| To change                                  | Edit                                                                           | Whose  |
| ------------------------------------------ | ------------------------------------------------------------------------------ | ------ |
| Product name, company, support email       | `src/config/site.ts`                                                           | Yours  |
| Colors, corner radius, hero layout         | `src/config/theme.ts`                                                          | Yours  |
| Logo                                       | `src/components/brand-mark.tsx`                                                | Yours  |
| Plans: prices, limits, trials, currency    | `src/config/plans.ts`, then `pnpm billing:setup`                               | Yours  |
| The sidebar's pages                        | `src/config/navigation.ts`                                                     | Yours  |
| Landing page layout                        | `src/app/[locale]/(marketing)/page.tsx`                                        | Yours  |
| Terms and privacy                          | `src/app/[locale]/(marketing)/terms` and `privacy`, texts in `marketing.legal` | Yours  |
| Email templates                            | `src/lib/email/templates/`                                                     | Yours  |
| The dashboard                              | `src/app/[locale]/(app)/dashboard/`                                            | Yours  |
| Tagline, landing copy, any text people see | `src/i18n/messages/<locale>/core.json`, in every language                      | Shared |
| A feature of your own                      | `.agents/skills/new-feature/SKILL.md`, copying `src/features/projects`         | Yours  |
| A table                                    | `src/lib/db/app-schema.ts`, then `pnpm db:generate`                            | Shared |
| A signed-in route                          | `src/lib/routes.ts`                                                            | Shared |
| An environment variable                    | `src/lib/env/schema.ts` and `.env.example`                                     | Shared |
| A language                                 | `.agents/skills/add-language/SKILL.md`, step by step                           | Shared |
| A background job                           | `src/lib/jobs/registry.ts`; `.agents/skills/add-job/SKILL.md`                  | Kit    |
| A limit or a plan                          | `.agents/skills/add-plan-or-limit/SKILL.md`                                    | Yours  |

In that order, the first day:

1. **Rebrand**: edit `src/config/site.ts` (name, company, support email), `src/config/theme.ts`
   (color palette, corner radius and hero layout), and the tagline and description (`site` in each
   language's `src/i18n/messages/<locale>/core.json`). Dark mode, emails, page titles and the
   colors of the icons and the share image follow automatically. **Replace the logo** too: the
   kit's own mark is drawn in `src/components/brand-mark.tsx`. Put your paths in `BRAND_MARK` (a
   32 × 32 grid), and the header, sidebar, icons and share image show them. A mark that isn't two
   paths also changes `src/app/icon.svg/route.ts`, `src/app/opengraph-image.tsx` and
   `src/lib/brand-icon.tsx`, which draw those two.
2. **Rewrite the landing page**: its text is under `marketing.home` in the messages files, its
   layout in `src/app/[locale]/(marketing)/page.tsx`.
3. **Replace the legal templates** (`marketing.legal` in the messages files, pages in
   `src/app/[locale]/(marketing)/terms` and `privacy`) with documents written for your business,
   then take their paths out of `PLACEHOLDER_LEGAL_PAGES` (`src/features/marketing/legal.ts`).
   Until then they show a notice and stay out of search results and the sitemap.
4. **Set your prices** (see below) and connect Stripe ([docs/billing.md](docs/billing.md)):
   `pnpm billing:setup --write` creates the prices in your Stripe account.

### Build your first feature

The example "Projects" feature is the template: copy it under your feature's name. An AI coding
agent does this with the `new-feature` skill (`.agents/skills/new-feature/SKILL.md`), which lists
every file to copy and every shared list to add a line to. By hand, say "Reports":

1. **Copy** `src/features/projects/`, `src/app/[locale]/(app)/projects/` and
   `e2e/projects.spec.ts` under the new name, renaming files, identifiers, routes and message keys
   (`Project` → `Report`, `/projects` → `/reports`).
2. **Table**: add it to `src/lib/db/app-schema.ts` with an `organizationId` column that cascades
   on delete. Settle the columns first, then run `pnpm db:generate` and `pnpm db:migrate` once.
3. **Reads and writes**: every query in `src/features/reports/queries.ts` filtered by the
   organization ID; every action in `actions.ts` following the four steps at the top of
   `src/features/projects/actions.ts`: who (`requireOrg()`), what (Zod), allowed (role and
   `can()`), write (scoped to `organization.id`).
4. **Shared lists**: `reports` in `SIGNED_IN_ROUTES` (`src/lib/routes.ts`) and in `NAV`
   (`src/config/navigation.ts`); the table in `src/lib/data-export/tables.ts` and its exporter in
   `organizationExporters` (`src/features/extensions.ts`); its events in
   `src/lib/events/types.ts`; a limit in `src/config/plans.ts`.
5. **Texts**: the Projects messages as a `reports` group, a `shell.nav.reports` label and the
   validation message `schemas.ts` uses (`projectNameTooLong`, renamed), in each language's `src/i18n/messages/<locale>/app.json`, your own messages file; see
   [docs/i18n.md](docs/i18n.md).
6. **Tests**: keep the copied "another organization's project is not found" test.

A line missing from a shared list fails a test or `pnpm typecheck`: the signed-in routes and the
sidebar (`src/__tests__/signed-in-routes.test.ts`), the data exports
(`src/lib/data-export/__tests__/`), the event names and limits, and the other languages' messages;
a missing English message fails the page, which the copied e2e test opens.
If Projects has no place in your product, rename it into your first feature instead of copying it
(the skill's "When Projects should go instead").

Never read an organization ID from the browser: always use the one `requireOrg()` returns. See
[docs/organizations.md](docs/organizations.md).

### Add or change a plan

Plans live in `src/config/plans.ts`: limits, display prices and support level; their names
and descriptions are under `plans` in the messages files. The pricing page, billing page and
limit checks all read from there. To add a limit, add it to `Limits` and check it with
`can(plan, "yourLimit", used)`. To add a paid plan, also add its Stripe price IDs;
[docs/billing.md](docs/billing.md) lists every place.

### With an AI coding agent

`AGENTS.md` and the skills in `.agents/skills/` tell Claude Code, Codex, Cursor, Copilot, Gemini
and Antigravity how this code is built.

- **How to run a skill:** in Claude Code (or any agent with slash commands), type `/<skill-name>`
  directly (for example, `/launch-check` or `/new-feature`). In Codex, Cursor, Copilot or Gemini,
  ask in plain language — `"Follow the <skill-name> skill ..."` — and the agent loads
  `.agents/skills/<skill-name>/SKILL.md` automatically.
- **Everyday tasks** come down to four skills (specialized ones — `add-plan-or-limit`,
  `add-language`, `add-job`, `add-billing-provider` — are picked up automatically when you ask for
  them):

| Everyday skill  | Example invocation                                      | When to use it                                                                |
| --------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `new-feature`   | `/new-feature` (or `"Follow the new-feature skill..."`) | Build a new organization-owned feature (or turn Projects into your first one) |
| `review-change` | `/review-change`                                        | Review a change against this codebase's rules before you commit it            |
| `visual-qa`     | `/visual-qa`                                            | Inspect the running app across desktop, phone, light/dark mode and languages  |
| `launch-check`  | `/launch-check`                                         | Pre-launch production readiness check before deploying to real users          |

Fill in the angle brackets and paste:

```text
Rebrand this app as <product name>, made by <company>, support email <address>. Follow README.md,
"Make it yours": src/config/site.ts, a palette in src/config/theme.ts, and the tagline and landing
page text in every language. Then run pnpm check.
```

```text
Follow the new-feature skill to turn the Projects example into <plural name, e.g. invoices>
(its "When Projects should go instead"). A record is <what it is and its fields>; <who may
create, edit and delete one>; plans allow <the limit per plan>. Stop when its "Done when" holds.
```

```text
Follow the add-plan-or-limit skill to set these plans in src/config/plans.ts: <each plan with its
monthly and yearly price and its limits>. Stop when its "Done when" holds.
```

```text
Follow the review-change skill to review my uncommitted changes against AGENTS.md. Fix what you
find, run the checks it names, and report their actual output.
```

```text
Follow the launch-check skill to verify branding, legal pages, production env, security headers,
pnpm check and pnpm build, and give me the live smoke checklist before deployment.
```

## Going live

[docs/deployment.md](docs/deployment.md) covers Vercel (`vercel.json` schedules the jobs cron
route) and Docker (`Dockerfile`, with images for the app, migrations and a jobs worker), the
production checklist, and the order of operations (database, migrations, billing webhook, email
domain, OAuth apps).

## Documentation

- [Authentication](docs/auth.md)
- [Organizations and roles](docs/organizations.md)
- [User journeys](docs/user-journeys.md): where each link and button leads, signed out and in
- [Billing](docs/billing.md)
- [Email](docs/email.md)
- [Background jobs](docs/jobs.md)
- [Notifications](docs/notifications.md)
- [Security headers](docs/security.md): the Content Security Policy, and allowing another origin
- [Error reporting and logs](docs/monitoring.md): Sentry or any compatible service, structured
  logs
- [Languages](docs/i18n.md)
- [Design system](docs/design.md): colors and the accent, type, spacing, page templates,
  rebranding
- [Deployment](docs/deployment.md)
- [Maintenance](docs/maintenance.md): deploying new versions, restarting services, logs, backups,
  rolling back, and releasing Deftbeam
- [Blog](docs/blog.md): writing posts, translations, drafts
- [Public demo](docs/demo.md): turn a deployment into a sandbox anyone can try
- [Pitfalls](docs/pitfalls.md): traps this codebase has already hit, and how to avoid them
- [Updating to a new version](docs/updating.md), with each version's changes and upgrade notes in
  the [changelog](CHANGELOG.md)

## Testing

```bash
pnpm check        # typecheck, lint, format, unit tests
pnpm db:up
pnpm test:e2e     # builds the app and runs every flow in a real browser
```

The end-to-end tests run against a production build with the local billing provider and the
email outbox, so they need no external services. Install the browser once with
`pnpm exec playwright install chromium`. They use a database of their own, your database's name
with `_e2e` added (created and migrated before each run), so they leave nothing in the data
`pnpm dev` shows. A run builds and starts the app itself, and stops when its port (3000) or
one of the next two (3001 and 3002, for the bot check) is taken: stop `pnpm dev` first, or set `PORT`
to the first of three free ones for the run. Two more runs cover other setups, each with a server of
its own: `pnpm test:e2e:no-billing` (`BILLING_PROVIDER=none`) and `pnpm test:e2e:demo`
(`DEMO_MODE`). Run them one after another, not alongside: each builds the app.

### What to run while developing

A full run builds the app three times and takes several minutes, so while a change is in progress
run only what it can affect, and leave the rest to a full test and to CI:

- **Always:** `pnpm check`. It runs every unit test and takes seconds, so it isn't narrowed.
- **The area you changed:** its spec, by name: `src/features/projects` is
  `pnpm test:e2e e2e/projects.spec.ts`; several specs can follow one command.
- **Shared code reaches further**, so add the specs of what it serves:

  | Changed                                                     | Also run                                         |
  | ----------------------------------------------------------- | ------------------------------------------------ |
  | `src/lib/billing/`, `features/billing`, plans and limits    | `billing`, `roles`, and specs that hit a limit   |
  | prices or trials in `src/config/plans.ts`                   | `billing`, `marketing`                           |
  | `src/lib/auth/`, permissions, roles, `requireOrg()`         | `auth`, `account`, `organizations`, `roles`      |
  | a layout, `src/proxy.ts`, `src/lib/routes.ts`, the sidebar  | `shell`, `marketing`, `auth`, one spec per area  |
  | `src/components/`, messages, `src/i18n/`                    | `i18n`, and the specs of the pages that use them |
  | `src/lib/env/schema.ts`, `next.config.ts`, security headers | `security`, `home`, and `pnpm build`             |
  | `src/lib/email/`, jobs, notifications                       | `jobs`, `notifications`, `auth`                  |
  | a migration or `src/lib/db/schema.ts`                       | the specs of the tables it changes               |
  | `src/config/site.ts` (the name), header or footer labels    | `auth`, `blog`, `home`, `marketing`, `i18n`      |

**A full test**, when you ask for one (before a release or a deployment, or "test everything"):
`pnpm check`, `pnpm build`, then `pnpm test:e2e`, `pnpm test:e2e:no-billing` and
`pnpm test:e2e:demo`. CI runs the same on every pull request and every push to `main`, so a change
sent as a pull request without one is still tested before it's merged; say in the pull request
which specs ran locally. A push to another branch isn't tested until then.

### When a test fails after your change

Read its message first: some say what to look at. Then decide which kind of test it is:

- **A promise the kit keeps for every product: fix the code, not the test.** One organization
  never sees another's records (`projects`, `organizations`, `roles`), the billing webhook is the
  only source of truth (`billing`), sign-in and sessions (`auth`, `account`), security headers and
  the Content Security Policy (`security`), and no page scrolls sideways on a phone.
- **A test of your own pages: update it in the same commit.** The home page, pricing, blog and
  changelog texts, which links the header shows, which plans exist: these tests describe the kit as
  it ships, so when you change what a page says or offers on purpose, change its test with it. A
  page you deleted takes its test with it.

### Continuous integration

`.github/workflows/ci.yml` runs the same checks on GitHub Actions for every pull request and every
push to `main`, all at once: `pnpm check` on Node.js 22 and 24, and each end-to-end suite (with
billing, without it, and the demo) in a job of its own, on the database `pnpm db:up` starts. It
needs no secrets or configuration. A push to `main` that changes only documentation skips the
end-to-end suites once the push before it passed; a pull request never does. What it depends on is in the `env` block at its top,
and the setup every job shares is in `.github/actions/setup`. When a suite fails, its traces are attached
to the run (open them with `pnpm exec playwright show-trace <file>`). To require it before
merging, add the CI checks as required status checks in your repository's branch protection
settings.

## Contributing

Contributions are welcome: bug reports, fixes, documentation and focused improvements. See
[CONTRIBUTING.md](CONTRIBUTING.md) for how to set up, the checks a change must pass, and how
contributions are licensed.

## Deftbeam and Deftbeam Pro

Deftbeam Pro is the commercial edition, built on the same code: moving to it keeps your code and
data model. Both run locally with no external accounts.

| Area                           | Deftbeam (free, MIT)                                                                                                                  | Deftbeam Pro adds                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in                        | Email and password, magic links, Google and GitHub                                                                                    | Two-factor, passkeys, a list of signed-in devices, email change; Microsoft, Apple and any OpenID Connect provider                                       |
| Single sign-on                 | —                                                                                                                                     | SAML per organization with verified domains, SCIM provisioning, and requiring two-factor or SSO                                                         |
| Organizations and roles        | Invitations; owners, admins, billing managers, members and viewers, each a set of permissions                                         | Roles each organization defines for itself from those permissions, as a plan feature                                                                    |
| Billing                        | Stripe Checkout and Customer Portal, or a built-in test provider; plan limits checked on the server; signed, idempotent webhooks      | Paddle (merchant of record, local payments, promo codes), free trials, seats that follow the member count, usage billing with credit packs and alerts   |
| Admin panel                    | —                                                                                                                                     | Staff in three tiers, with two-factor: find users and organizations, ban, sign in as a user with a reason, give plans by hand, revenue, an operator log |
| Activity and integrations      | Every change recorded as an event, for you to build on                                                                                | An activity log with filters and CSV export, API keys with a REST API and its docs, signed outgoing webhooks with retries                               |
| Files                          | —                                                                                                                                     | Profile pictures, organization logos and attachments, in S3-compatible storage or on disk, with a per-plan storage limit                                |
| AI                             | —                                                                                                                                     | Drafting with AI in the example feature, with tokens metered per plan                                                                                   |
| Email and notifications        | React Email over any SMTP server or Resend, with retries; in-app notifications with per-person preferences                            | Security notices and trial reminders                                                                                                                    |
| Background jobs                | A queue in PostgreSQL (pg-boss), run by the app, a worker or a cron route                                                             | Seat sync, trial reminders, usage charges and webhook deliveries                                                                                        |
| Marketing                      | Landing and pricing pages, an MDX blog with RSS, a changelog page, sitemap, share image                                               | —                                                                                                                                                       |
| Analytics and errors           | Product analytics (PostHog) and error reporting (Sentry or compatible), both off until you turn them on                               | —                                                                                                                                                       |
| Privacy                        | Downloads of a person's and an organization's data, account deletion                                                                  | —                                                                                                                                                       |
| Languages                      | English and Simplified Chinese, emails included                                                                                       | —                                                                                                                                                       |
| Keeping only what you need     | —                                                                                                                                     | `pnpm module:remove` takes an optional part out with everything it added                                                                                |
| Instructions for coding agents | `AGENTS.md` and eight skills (add a feature, plan or limit, language, job, billing provider; code review; visual check; launch check) | Skills for its own parts, and for evaluating and testing a change                                                                                       |
| Tests                          | Unit (Vitest) and end-to-end (Playwright), run in CI                                                                                  | The same, for every part it adds                                                                                                                        |
| License and updates            | MIT; open source                                                                                                                      | A commercial license, paid once; a private repository with 12 months of updates, renewable                                                              |

## License

Deftbeam is released under the MIT license; see [LICENSE](LICENSE). Third-party components keep
their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
