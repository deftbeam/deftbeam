# Deployment

Deftbeam is a standard Next.js app with a PostgreSQL database. It runs on [Vercel](#vercel),
anywhere that runs a [Docker](#docker-compose) container, or a server you run with
[Coolify](#coolify).

## Deploy in five minutes

The **Deploy with Vercel** button in the README gives you a running copy to try, with no setup
beforehand. You need a GitHub account, a Vercel account and a [Resend](https://resend.com) account
(the free plan is enough).

1. Click the button. Vercel copies the repository to your GitHub account and offers to create a
   Postgres database with Neon; accept it. Neon sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
2. Fill in the variables Vercel asks for:
   - `BETTER_AUTH_SECRET` and `CRON_SECRET`: two different random values, each from
     `openssl rand -base64 32`.
   - `RESEND_API_KEY`: from Resend's dashboard (API Keys).
   - The rest have working defaults: email through Resend from `onboarding@resend.dev`,
     `BILLING_PROVIDER=none` and `JOBS_RUNNER=cron`.
3. Deploy. The production build applies the migrations (`vercel.json` runs
   `scripts/migrate.mjs --vercel` first), and the app takes its address from Vercel, so
   `NEXT_PUBLIC_APP_URL` can stay unset for now.
4. Open the app and sign up **with the email address of your Resend account**. Until you verify a
   domain in Resend, it sends only from `onboarding@resend.dev` and only to that address, so
   confirmation emails to anyone else are refused.

What you have then is the whole app with billing switched off: everyone is on the Free plan, and
Settings > Billing tells owners that payments aren't set up. To turn it into your product:

- **Payments:** set up Stripe as [billing.md](billing.md) describes, set `BILLING_PROVIDER=stripe`
  and the `STRIPE_*` variables in Vercel (Settings > Environment Variables), and redeploy.
- **Your domain:** add it in Vercel, set `NEXT_PUBLIC_APP_URL` to `https://` plus the domain, and
  redeploy. Links in emails use this address.
- **Email to everyone:** verify your domain in Resend and set `EMAIL_FROM` to an address on it.
- **The rest of the checklist** below: sign-in providers, your terms and privacy policy, your
  product's name.

Preview deployments (every branch you push) use the same database and skip migrations, so a
branch's migration only runs once it reaches production. They also use the production address for
sign-in and email links unless you set `NEXT_PUBLIC_APP_URL` for the Preview environment.

## Before the first deploy

- [ ] A production PostgreSQL database (Neon, Supabase, RDS, ...)
- [ ] A new `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), never the development one
- [ ] `NEXT_PUBLIC_APP_URL` set to the real `https://` address
- [ ] Stripe in live mode (prices, Customer Portal, webhook endpoint); see
      [billing.md](billing.md)
- [ ] An email provider: any SMTP server (Gmail, Outlook, QQ Mail, ...) or Resend
      ([email.md](email.md)), checked with `pnpm email:test you@example.com`
- [ ] Production apps for the sign-in providers you use ([auth.md](auth.md))
- [ ] Where background jobs run (`JOBS_RUNNER`): the app server, a worker container, or Vercel
      Cron ([jobs.md](jobs.md))
- [ ] Your own terms and privacy policy, with `/terms` and `/privacy` taken out of
      `PLACEHOLDER_LEGAL_PAGES` (`src/features/marketing/legal.ts`), or search engines skip them
- [ ] Your name, company and support email in `src/config/site.ts`, and your logo in
      `src/components/brand-mark.tsx`

The app validates every variable when it starts and refuses to run if one is missing or wrong,
naming each problem. In particular it refuses `BILLING_PROVIDER=local` on a real domain.

### Production environment

```bash
NEXT_PUBLIC_APP_URL=https://app.yourdomain.com
DATABASE_URL=postgres://...
BETTER_AUTH_SECRET=...
BILLING_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
STRIPE_PRICE_BUSINESS_MONTHLY=price_...
STRIPE_PRICE_BUSINESS_YEARLY=price_...
EMAIL_TRANSPORT=smtp
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=hello@yourdomain.com
SMTP_PASSWORD=...
EMAIL_FROM=YourApp <hello@yourdomain.com>
# Or OAuth2 (SMTP_AUTH=oauth2), or EMAIL_TRANSPORT=resend with RESEND_API_KEY: see email.md
# Optional: GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET
# Background jobs: app (default), worker (with the worker container), or on Vercel:
# JOBS_RUNNER=cron and CRON_SECRET=... (openssl rand -base64 32)
```

Before deploying, put these in a `.env.production` (git ignores it) and check them:

```bash
pnpm dev:doctor --production
```

It reads only that file (pass another path after `--production`), validates it as the app will
at startup, and says what's missing or risky for the providers you chose: an `http://` or local
address, email that would only go to the outbox, Stripe test keys, and how background jobs will
run. Nothing on this machine is touched.

### Migrations

Apply migrations **before** the new version starts serving traffic:

- from your machine or CI: `DATABASE_URL=<production url> pnpm db:migrate:deploy`
- with Docker Compose: the `migrate` service, on every deploy (below)

Migrations are the SQL files in `drizzle/`, written by `pnpm db:generate` and committed with the
code that needs them.

## Vercel

1. Import the repository in Vercel. The defaults (Next.js, `pnpm install`, `pnpm build`) are
   right.
2. Add the production environment variables (Settings > Environment Variables), including
   `JOBS_RUNNER=cron` and a `CRON_SECRET` (`openssl rand -base64 32`). The build refuses to run
   on Vercel without them.
3. Deploy: the production build applies the migrations first (`vercel.json`).
4. Point the Stripe webhook at `https://<your domain>/api/billing/webhook`.

**Background jobs on Vercel:** functions stop between requests, so jobs run when Vercel Cron
calls `/api/jobs/run`. `vercel.json` schedules it once a day (03:00 UTC), the most the Hobby
plan allows; Vercel sends the `CRON_SECRET` with each call. Emails are still sent immediately;
only a failed send waits for the next call to be retried, so on the Pro plan run it more often,
for example every 10 minutes (`"schedule": "*/10 * * * *"`). See [jobs.md](jobs.md).

**Database connections on serverless:** each function instance opens its own connections. Use
your provider's **pooled** connection string. If the pooler runs in transaction mode (Supabase
on port 6543, PgBouncer), disable prepared statements in `src/lib/db/index.ts`:
`postgres(env.DATABASE_URL, { prepare: false })`.

## Docker Compose

`docker-compose.yml` runs the whole app (the database, its migrations, the app and, if you like,
a jobs worker) with one command, on your computer or on a server. Which environment it runs is
decided by one settings file: Compose reads its own values from it (the project name, the ports,
the database password, the app's address) and gives the app the rest.

| Service   | What it is                                                                |
| --------- | ------------------------------------------------------------------------- |
| `db`      | PostgreSQL, with its data in the environment's own volume                 |
| `migrate` | Applies the migrations, then exits; the app waits for it to succeed       |
| `app`     | The app, built for the address in `NEXT_PUBLIC_APP_URL` (`--profile app`) |
| `worker`  | Optional: background jobs in their own container (`--profile worker`)     |

### On your computer

```bash
pnpm docker:up     # build and start db, migrate and app; waits until the app is healthy
pnpm docker:down   # stop them (the database's data stays)
```

It reads `.env`, like `pnpm dev`: open `NEXT_PUBLIC_APP_URL`, and emails land in `.outbox/`. Set
`APP_PORT` to the port in that address. Inside Docker the app always uses the `db` service, so
`DATABASE_URL` in `.env` stays as it is for `pnpm dev`. Stop `pnpm dev` first, or give the two
different ports: both use the same database.

### On a server

You need Docker Engine with its Compose plugin, and a reverse proxy for HTTPS in front (Caddy,
nginx, a cloud load balancer). The app listens on `127.0.0.1:APP_PORT` only, so the proxy is the
way in; it must set `x-forwarded-for` ([auth.md](auth.md#rate-limiting-behind-a-proxy)).

1. Clone the repository on the server and copy `.env.example` to `deploy/.env.production`
   (`.gitignore` keeps it out of git). Fill it in as "Production environment" above describes,
   and set the Compose values for this environment:

   ```bash
   COMPOSE_PROJECT_NAME=yourapp-production
   ENV_FILE=deploy/.env.production
   APP_PORT=3000
   POSTGRES_PASSWORD=...          # openssl rand -hex 24
   NEXT_PUBLIC_APP_URL=https://app.yourdomain.com
   ```

   `DATABASE_URL` can stay as it is: Compose gives the app the `db` service. Check the file with
   `pnpm dev:doctor --production deploy/.env.production` on your own machine if you like.

   Then create the folder the app writes emails to while `EMAIL_TRANSPORT=outbox`, owned by the
   user it runs as in the container (`node`, user ID 1000). Docker would create it as root, and
   the app couldn't write there:

   ```bash
   mkdir -p .outbox && sudo chown -R 1000:1000 .outbox
   ```

2. Start it, and run the same command to deploy each new version after `git pull`:

   ```bash
   docker compose --env-file deploy/.env.production --profile app up -d --build --wait
   ```

   It builds the image, applies the migrations, replaces the app container and waits until
   `/api/health` answers. The old container serves until then, so a deploy shows errors for a few
   seconds at most.

3. For staging next to it, make `deploy/.env.staging` the same way with its own
   `COMPOSE_PROJECT_NAME`, `ENV_FILE`, `APP_PORT` and `POSTGRES_PORT`, and run the command with
   it. Each environment has its own containers, image and database.

Every `docker compose` command takes the same `--env-file`, so it acts on that environment only:

```bash
E="--env-file deploy/.env.production"
docker compose $E logs -f app                                  # follow the app's log
docker compose $E exec -T db pg_dump -U deftbeam -Fc deftbeam > backup.dump   # a backup
docker compose $E --profile app down                           # stop (the data stays)
```

`-U` and the database name are your `POSTGRES_USER` and `POSTGRES_DB`.

### Backups

Backups are what bring data back after a mistake, a bad migration or someone deleting things on
purpose; deleting an organization in the app only waits 30 days before it's gone (see
[organizations.md](organizations.md)). Choose one:

- **A managed database** (Neon, Supabase, RDS, ...): turn on its backups with point-in-time
  recovery. They're taken off the server for you, and restore to any minute in their window.
- **The database in Docker Compose**: add `--profile backup` to the `up` command. It starts
  the services below; each catches what the one before misses.

| Service        | What it does                                                                       | What it covers              |
| -------------- | ---------------------------------------------------------------------------------- | --------------------------- |
| `backup`       | `pg_dump` at start and every 24 hours into `BACKUP_DIR`, kept `BACKUP_DAYS` days   | a bad migration, a slip     |
| `offsite`      | hourly: new dumps copied, encrypted, to a bucket on another provider               | losing the server           |
| `offsite`      | hourly: pings `BACKUP_PING_URL`, or its `/fail` when no dump is under 26 hours old | a backup failing quietly    |
| `restore-test` | monthly: restores the newest copy into a throwaway database and counts the rows    | a backup that can't restore |

`BACKUP_DIR` is `./backups` by default (14 days, `scripts/db-backup.sh`; `docker compose $E logs
backup` shows each dump). A path you set needs its leading `./`: without it Compose takes it for
a volume's name and refuses to start the profile. Without the `OFFSITE_*` settings, the
`offsite` service only logs that the dumps stay on the server.

**Set up the off-site copy and the alert** (`.env.example` explains each setting):

1. A bucket at a provider other than your server's, such as Backblaze B2 or Cloudflare R2 (any
   S3-compatible storage). Dumps of a young product are a few megabytes.
2. A key for that bucket that can list, read and write but **not delete**, so someone who breaks
   into the server can't remove the copies too: with B2, create it with the `b2` command-line
   tool and only `listFiles,readFiles,writeFiles` (the web form's "Read and Write" includes
   deleting); R2's tokens can always delete, so add a bucket lock rule (30 days) instead.
3. A lifecycle rule on the bucket that removes copies after, say, 90 days: the server never
   deletes them (B2: hide after 90 days, delete 1 day later; R2: delete after 90 days).
4. Two checks at healthchecks.io or a similar service: one with a 1-hour period and a 2-hour
   grace for `BACKUP_PING_URL`, one with a 31-day period for `RESTORE_PING_URL`.
5. Fill in the `OFFSITE_*` settings and both URLs in the environment's settings file, with
   `OFFSITE_PASSWORD` from `openssl rand -base64 32`. Store that password in your password
   manager now: the copies can't be read without it.
6. Start the profile again. Within five minutes `docker compose $E logs offsite` says
   `copies up to date` and the check turns green.

**Test a restore every month**, from the server's crontab (`crontab -e`, the repository's path
in place of `/srv/app`):

```bash
0 4 1 * * cd /srv/app && E="--env-file deploy/.env.production" && docker compose $E run --rm offsite fetch && docker compose $E run --rm restore-test
```

`offsite fetch` downloads and decrypts the newest copy into `BACKUP_DIR/from-offsite/`, so the
bucket, the key and the password are tested along with the dump. `restore-test` restores it
inside its own container, prints each table's rows and pings `RESTORE_PING_URL` only when it
worked; the live database is never touched. Without off-site copies it tests the newest local
dump. Run both by hand once after setting up.

**To restore** a dump, stop the app and any worker so nothing writes meanwhile, then load it (the file from
`BACKUP_DIR`, or `BACKUP_DIR/from-offsite/` after `offsite fetch`):

```bash
docker compose $E stop app worker
docker compose $E exec -T db pg_restore -U deftbeam -d deftbeam --clean --if-exists < backups/<file>.dump
docker compose $E --profile app up -d --wait          # with a worker, add --profile worker
```

**On a new server**, after losing one: everything but the data and the settings is in git, so
keep a copy of each settings file (above all `OFFSITE_PASSWORD`, the providers' keys and
`BETTER_AUTH_SECRET`, whose loss signs everyone out) in your password manager. Set the server
up with them, start the database alone (`docker compose $E up -d --wait db`), fetch and restore
the newest copy as above, then deploy and point the DNS at it. Payments between the dump and the
loss were delivered to the old server and aren't sent again: replay their webhook events from
the payment provider's dashboard; processing is idempotent, so replaying one already recorded
changes nothing.

- To run background jobs separately, set `JOBS_RUNNER=worker` in the settings file and add
  `--profile worker` to the command. Stopping a worker lets jobs in progress finish first
  ([jobs.md](jobs.md)).
- Changing `NEXT_PUBLIC_APP_URL`, `ANALYTICS_PROVIDER` or `ANALYTICS_PAGE_VIEWS` means building again;
  the command above always does.
- To build elsewhere (in CI, or on a bigger machine) and only start images here, set
  `APP_IMAGE` and `MIGRATE_IMAGE` to their names, `docker compose ... pull`, then run the command
  above with `--no-build` in place of `--build`. Each image carries the address it was built for
  (`docker image inspect -f '{{index .Config.Labels "app.url"}}' <image>`).
- The app listens on IPv6 and IPv4 (`::`). On a server whose kernel has IPv6 turned off, set
  `APP_HOSTNAME=0.0.0.0` in the settings file.
- The image runs as a non-root user (`node`, user ID 1000) and its health check is `GET /api/health`: `200
{"status":"ok"}` when the database answers, `503` when it doesn't.
- Migrations only move forward. To roll back, check out the previous commit and run the command
  again; a release whose migration must be undone needs a new migration.

### Without Compose

The `Dockerfile` builds the same images by hand, for a platform that runs containers but not
Compose, or a database you host elsewhere:

```bash
# NEXT_PUBLIC_APP_URL is compiled into the browser code, so it's a build argument. With analytics
# on, add --build-arg ANALYTICS_PROVIDER=..., and --build-arg ANALYTICS_PAGE_VIEWS=false if you set it
# (docs/analytics.md, "With Docker").
docker build --build-arg NEXT_PUBLIC_APP_URL=https://app.yourdomain.com -t yourapp .
docker build --target migrate -t yourapp-migrate .
docker build --target worker -t yourapp-worker .               # optional

docker run --rm --env-file .env.production yourapp-migrate     # apply migrations
docker run -d -p 3000:3000 --env-file .env.production yourapp  # start the app
```

Every variable but these is read when the container starts and isn't baked into the image, and
`.dockerignore` keeps `.env` files out of it. That includes the sign-in providers: the image is
built without them, and the buttons follow the container's variables.

## Coolify

[Coolify](https://coolify.io) deploys from your Git repository onto a server of your own, with
HTTPS for your domain. It starts every service in a Compose file and ignores Compose profiles,
which `docker-compose.yml` relies on, so use `docker-compose.coolify.yml`: the database, the
migrations and the app, the same images with the same hardening.

1. In Coolify, add a resource from your repository with the **Docker Compose** build pack, and
   set its **Docker Compose Location** to `/docker-compose.coolify.yml`.
2. In its environment variables, set the production values ("Production environment" above)
   and `POSTGRES_PASSWORD` (`openssl rand -hex 24`). Coolify won't deploy while
   `POSTGRES_PASSWORD` or `NEXT_PUBLIC_APP_URL` is empty. Leave `DATABASE_URL` out: the file
   gives the app and the migrations the `db` service.
3. Under **Domains**, give the `app` service your address with the port the app listens on,
   `https://app.yourdomain.com:3000`. `NEXT_PUBLIC_APP_URL` is the same address without the port.
4. Deploy. Coolify builds the images, `migrate` applies the migrations and exits, then the app
   starts. Deploying a new version does the same.

- **Background jobs** run in the app (`JOBS_RUNNER=app`, the default); this file has no worker.
- **Backups:** the `db` service keeps its data in a volume on the server, which is not a backup.
  For production, prefer a managed database with point-in-time recovery ([Backups](#backups)):
  delete the `db` service, its `depends_on` entry and its volume from the file, and set
  `DATABASE_URL` in place of the file's `DATABASE_URL` line. Otherwise dump it from the server
  regularly: `docker exec <the db container> pg_dump -U deftbeam -Fc deftbeam > backup.dump`.
- `POSTGRES_PASSWORD` is read when the volume is created; changing it afterwards leaves the
  database with the old one, and the app can't connect until you change it back.
- Changing `NEXT_PUBLIC_APP_URL`, `ANALYTICS_PROVIDER` or `ANALYTICS_PAGE_VIEWS` needs a new deployment,
  which builds the app again for it. Keep all three available during the build (Coolify's default).
- Coolify's proxy is the only way in and sets `x-forwarded-for`, which the rate limits need
  ([auth.md](auth.md#rate-limiting-behind-a-proxy)).

## After deploying

- Sign up with a real address and confirm the email arrives.
- Check a paid plan with a 100%-off, single-use promotion code and a real card, as
  [billing.md](billing.md) describes ("Checking it live without spending money"): it charges
  nothing, where a payment and a refund would cost Stripe's processing fee. Check Settings >
  Billing updates, then cancel.
- In Stripe, check the webhook endpoint shows successful deliveries.
- Search the app's (or worker's) logs for `job failed, no retries left`: each line is a job that
  failed every attempt. Production logs are JSON, one object a line, so a log service can filter on
  `scope` = `jobs` and `level` = `error`.
- Turn on backups for the database.

## When something doesn't work

Look in the server's log first: each line names its area (`scope` in production's JSON lines,
`[billing]` in development; [monitoring.md](monitoring.md#logs)). `pnpm dev:doctor --production`
checks a deployment's variables, from `.env.production` or the file you name.

**The app doesn't start, or every page fails.** The log has `Invalid environment variables` and
lists each one with what to set. If the variables are fine, open `/api/health`: a 503 means the
database can't be reached (`DATABASE_URL`). Errors naming a missing table or column mean the
migrations haven't run ([Migrations](#migrations)).

**Someone paid, but their plan didn't change; or renewals and cancellations don't arrive.** Open the
webhook endpoint's deliveries in the payment provider's dashboard:

- **400:** the signature was refused, and the log has `webhook refused` with the reason. Nearly
  always the webhook secret belongs to another endpoint, or to test mode instead of live mode. A
  first purchase can still work then, because the billing page reads the checkout back itself, so
  don't take it as proof that webhooks arrive.
- **500:** the event was accepted but processing it failed. The log has the error, such as
  `uses an unknown price` with the price ID and what to set (often `pnpm billing:setup`, which
  labels the products).
- **No deliveries:** the endpoint's address is wrong, or it isn't subscribed to the events in
  [billing.md](billing.md).

Failed deliveries are sent again for a while. Once it's fixed, resend older ones from the same page;
an event that was already processed is skipped.

**Emails don't arrive.** Run `pnpm email:test you@example.com` with the deployment's email settings
in `.env`: it explains a refused login or connection. In the log, `sending failed, will retry`
(`email`) gives the provider's reason, and `EMAIL_TRANSPORT=outbox in production` means emails are
only written to disk. If sending works, look in spam and check that `EMAIL_FROM` is an address your
provider lets you send from ([email.md](email.md)).

**Signing in is refused.** `Invalid origin` in the log means the app is open at another address than
`NEXT_PUBLIC_APP_URL` (`www.` and `http://` count as different). It's compiled into the browser code, so
build again after changing it. A Google or GitHub page that complains about the redirect address
needs the callback URL in [auth.md](auth.md#sign-in-providers), with this same address.

**Background work doesn't happen** (email retries, the daily cleanup). Something must process jobs:
with `JOBS_RUNNER=worker` a `pnpm jobs:work` process, with `cron` a scheduled call to
`/api/jobs/run`, which answers 401 for a wrong `CRON_SECRET` and 404 when `JOBS_RUNNER` isn't `cron`
([jobs.md](jobs.md)).

**A customer sees "Something went wrong" with a reference.** Search the log (or the error reports)
for that reference: Next.js logs the full error with the same digest.
