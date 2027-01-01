# Maintenance

The everyday jobs of keeping a deployed Deftbeam app running: deploying a new version, restarting
its Docker services, reading its logs, backups, rolling back and rotating a secret, plus the
release procedure for this repository itself. Each task gives the commands; the reasons and the
first-time setup are in [deployment.md](deployment.md), which this page links to.

The commands below assume the Docker Compose setup on a server ([deployment.md](deployment.md#on-a-server)):
a clone of your repository on the server, with one settings file per environment,
`deploy/.env.production` (and `deploy/.env.staging` if you have staging). On Vercel, deploys,
restarts and logs are in Vercel's dashboard instead; the backup, rollback and secret sections
still apply.

## Before you start

Every command for an environment takes that environment's settings file, so it can't touch
another one. Set it once per shell:

```bash
cd /path/to/your/clone
E="--env-file deploy/.env.production"     # or deploy/.env.staging
```

| Service             | What it is                                                   | Restarts on its own       |
| ------------------- | ------------------------------------------------------------ | ------------------------- |
| `db`                | PostgreSQL, data in the environment's own volume             | yes (`unless-stopped`)    |
| `migrate`           | Applies migrations, then exits; the app waits for it         | no, it runs once per `up` |
| `app`               | The app (`--profile app`)                                    | yes                       |
| `worker`            | Optional background jobs (`--profile worker`)                | yes                       |
| `backup`, `offsite` | Nightly dumps and their off-site copies (`--profile backup`) | yes                       |

## Deploy a new version

```bash
git pull
docker compose $E --profile app up -d --build --wait
```

It builds the image, applies the migrations, replaces the app container and waits until
`/api/health` answers. The old container serves until then. With a worker or backups, add the
same profiles you started with (`--profile worker`, `--profile backup`), or those containers keep
running the old version.

**When the version adds migrations** (new files in `drizzle/`), take a dump right before deploying:
migrations only move forward, so the dump is the way back. With the backup service running:

```bash
docker compose $E restart backup              # it dumps the database when it starts
docker compose $E logs --since 1m backup      # wait for "backup: wrote ..."
```

With staging, deploy there first, try the version on the staging address, then run the same
commands with production's file.

Afterwards: open `/api/health` (`200 {"status":"ok"}`), sign in, and look at the log for errors
(below). [deployment.md](deployment.md#after-deploying) has the full list for a first deploy.

## Restart services

| To                                              | Run                                                     |
| ----------------------------------------------- | ------------------------------------------------------- |
| Restart the app (same image, same settings)     | `docker compose $E restart app`                         |
| Restart the worker                              | `docker compose $E restart worker`                      |
| Apply a changed settings file (not the address) | `docker compose $E --profile app up -d --wait`          |
| Apply a changed `NEXT_PUBLIC_APP_URL`           | the deploy command above (`--build`): it's compiled in  |
| Stop everything, keeping the data               | `docker compose $E --profile app --profile worker down` |
| Start it again                                  | `docker compose $E --profile app up -d --wait`          |
| See what runs and whether it's healthy          | `docker compose $E ps`                                  |

`restart` keeps the container's old environment: after editing the settings file, use `up -d`,
which recreates only the containers whose settings changed.

**After a server reboot** the containers come back by themselves once Docker starts
(`restart: unless-stopped`), as long as Docker starts at boot (`sudo systemctl enable docker`).
Check with `docker compose $E ps`. A container you stopped by hand stays stopped until you start it.

**Never** add `-v` to `down` unless you mean to delete the database: it removes the volume.

## Logs

```bash
docker compose $E logs -f app                 # follow the app's log
docker compose $E logs --since 1h app worker  # the last hour of both
docker compose $E logs migrate                # why a deploy's migration failed
```

Production logs are JSON, one object a line. Each line names its area in `scope` (`billing`,
`email`, `jobs`, ...). Two searches worth knowing:

- `job failed, no retries left`: a background job that failed every attempt.
- `Invalid environment variables`: the app refused to start; the line lists what to set.

A customer's "Something went wrong" reference is the digest of a logged error: search the log for
it. [deployment.md](deployment.md#when-something-doesnt-work) goes through the usual failures.

## Backups

Start each environment with `--profile backup` once and it dumps the database every 24 hours into
`BACKUP_DIR`; with the `OFFSITE_*` settings filled in, it also copies each dump, encrypted, to
another provider, and alerts you when no recent dump exists. The setup, including the monthly
restore test from `crontab`, is in [deployment.md](deployment.md#backups).

Check now and then:

```bash
docker compose $E logs --since 48h backup offsite   # a dump a day, "copies up to date"
ls -lh backups/                                     # or your BACKUP_DIR
```

**Restore** a dump. Stop the app and, if you run one, the worker first, so nothing writes meanwhile:

```bash
docker compose $E stop app worker
docker compose $E exec -T db pg_restore -U <POSTGRES_USER> -d <POSTGRES_DB> --clean --if-exists < backups/<file>.dump
docker compose $E --profile app up -d --wait          # with a worker, add --profile worker
```

Keep a copy of each settings file in your password manager. Without `BETTER_AUTH_SECRET` everyone
is signed out; without `OFFSITE_PASSWORD` the off-site copies can't be read.

## Roll back

```bash
git log --oneline -5                 # find the last good commit
git checkout <last good commit>
docker compose $E --profile app up -d --build --wait
```

Migrations only move forward: rolling the code back leaves newer tables and columns in place,
which works while migrations only add things. A migration that has to be undone needs a new
migration. When the bad version is fixed, `git checkout main && git pull` and deploy as usual.

## Rotate a secret

1. Make the new value at the provider (or `openssl rand -base64 32` for your own secrets).
2. Put it in the environment's settings file.
3. Apply it: `docker compose $E --profile app up -d --wait` (add `--profile worker` if you run one).
4. Revoke the old value at the provider, then watch the log for a few minutes.

Rotating `BETTER_AUTH_SECRET` signs everyone out. `pnpm dev:doctor --production
deploy/.env.production`, run on your own machine with a copy of the file, checks it.

## Take a new Deftbeam version

Bring it into your copy as [updating.md](updating.md) describes (read the version's upgrade notes
in `CHANGELOG.md` first), run the gates locally, push, then deploy as above. Watch the upgrade notes
for new required settings: add them to each settings file before deploying.

## Routine checks

| How often      | Check                                                                                 |
| -------------- | ------------------------------------------------------------------------------------- |
| After a deploy | `/api/health`, sign in, the log for errors, the payment provider's webhook deliveries |
| Weekly         | `job failed, no retries left` in the log; the backup alert is green                   |
| Monthly        | The restore test ran (its check is green); disk space (`df -h`, `docker system df`)   |
| Quarterly      | Rehearse a rollback on staging; update the server (`apt upgrade`, then a reboot)      |

`docker image prune` frees the space old images take after many deploys; it leaves the running
ones alone.

## Releasing Deftbeam (maintainers of this repository)

Releases are cut from `main`; daily work happens on `dev`. From the release commit until the tag,
nothing else is committed.

1. **Release commit:** in `CHANGELOG.md`, rename "Unreleased" to `## X.Y.Z (date)`, and set
   `version` in `package.json`.
2. **Gates on that commit:** `pnpm check`, `pnpm build` and `pnpm test:e2e` (and
   `pnpm test:e2e:no-billing` and `pnpm test:e2e:demo`) pass.
3. **Fresh-clone rehearsal:** clone into a folder whose name no other Compose project uses, then
   `pnpm install`, `pnpm dev:setup`, `pnpm dev`, and sign in as the demo user. Stop any other
   PostgreSQL on 5432 first: `dev:setup` uses whichever database answers there.
4. **Docker smoke test**, against a fresh database: the `migrate` image applies the migrations,
   twice without error; the app image answers `/api/health` with 200, then 503 once the database
   stops; an empty environment makes the container exit with code 1 and name the variables; the
   `worker` image logs that it started and stops cleanly on `docker stop`.
5. **Push once**, after all of the above: `main`, then wait for CI to be green.
6. **Tag:** `git tag -a vX.Y.Z -m "Deftbeam vX.Y.Z"`, push the tag, and optionally publish a GitHub
   release with the changelog section.

CI (`.github/workflows/ci.yml`) runs on pull requests and pushes to `main`; a push that changes only
documentation runs `pnpm check` and skips the end-to-end suites. Each push to `main` costs a full
run, so batch them. `.github/workflows/security.yml` scans for committed secrets and
unsafe code; dependencies are checked by hand with `pnpm audit --prod` ([security.md](security.md)).
