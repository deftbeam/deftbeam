# Updating to a new Deftbeam version

New versions bring fixes, security updates and features. This page explains how to bring one into
your customized copy. [`CHANGELOG.md`](../CHANGELOG.md) lists what each version changes and its
**upgrade notes**: read them first.

## Which files are whose

Updates change the kit's own code freely. They avoid your files, and when they can't, the
changelog says so. Knowing which is which tells you where to expect merge conflicts.

**Kit code: take updates as they are.** You rarely need to edit these; if you do, expect to merge
your edits by hand on each update.

- `src/lib/` (auth, billing, email sending, forms, navigation, env loading), except the shared
  files below
- `src/components/ui/` (shadcn/ui primitives)
- `src/app/[locale]/(auth)/`, `src/app/[locale]/(setup)/`, `src/app/[locale]/(app)/settings/`,
  `src/app/[locale]/billing/`, `src/app/api/`
- `src/i18n/` except the messages files
- `src/features/` `auth`, `account`, `organizations`, `billing` and `shell`
- `scripts/`, `e2e/support/` and the kit's end-to-end tests
- `docs/` (except the two pages below), `.github/workflows/ci.yml`, `.github/actions/`, `Dockerfile`, `docker-compose.yml`,
  `docker-compose.coolify.yml`, the tool configs
  (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`,
  `playwright.config.ts`, `drizzle.config.ts`), `THIRD_PARTY_NOTICES.md`
- `src/lib/db/auth-schema.ts`: generated. If an update changes it, take the kit's version (or run
  `pnpm auth:generate` after merging `scripts/auth-schema.config.mts`).

**Shared: both of you edit these.** Conflicts are normal; keep both sides.

- `src/lib/env/schema.ts` and `.env.example`: your variables and the kit's
- `src/lib/db/app-schema.ts` and `src/lib/db/schema.ts`: your tables
- `drizzle/`: see [Database migrations](#database-migrations) below
- `src/lib/routes.ts`, `src/proxy.ts`, `src/app/robots.ts`, `src/app/sitemap.ts`: your routes
- `src/i18n/messages/<locale>/core.json` and the other areas: the kit's texts, with your changes
  to its wording. Updates add keys and seldom change existing ones; keep your wording where it
  conflicts, and run `pnpm test`, which reports keys missing from any language
- `package.json` and `pnpm-lock.yaml`: merge `package.json`, then let `pnpm install` rewrite the
  lockfile; never merge the lockfile by hand
- `AGENTS.md` (the rules every coding agent reads; `CLAUDE.md` imports it): your rules and the
  kit's; `README.md`: if you've rewritten it, skip the kit's changes
- `docs/user-journeys.md` and `docs/architecture.md`'s "Extension points": your ways in and
  lists beside the kit's, which `AGENTS.md` points to

**Yours: updates leave these alone**, or the changelog calls out the change.

- Your settings, all of `src/config/`: `site.ts` (name, company, support email), `theme.ts`
  (look), `plans.ts` (plans, prices, limits) and `navigation.ts` (the sidebar's pages). When an
  update needs a change here, such as a field every plan must have, the changelog says so and
  `pnpm typecheck` points at the line.
- Your features: `src/features/<name>/`, their pages and end-to-end tests, and their text in
  `src/i18n/messages/<locale>/app.json`
- Branding and copy: `src/components/brand-mark.tsx` and `src/lib/brand-icon.tsx` (the logo), `src/app/globals.css`, `src/app/palettes.css`, `src/app/icon.svg/`, `src/app/opengraph-image.tsx`,
  `src/app/[locale]/(marketing)/`, `src/features/marketing/`, `src/lib/email/templates/`,
  `src/app/[locale]/(app)/dashboard/`
- The Projects example (`src/features/projects/` and its pages and test): updates may improve it,
  since it's the template new features copy. Delete it when you no longer need it, or turn it
  into your first feature (the `new-feature` skill), and skip its changes from then on.

## Bringing in a new version

Keep the untouched kit on a branch of its own, `deftbeam`, and merge it into your work. Git then
knows what you changed and what the kit changed, and asks you only about real conflicts.

**If your repository started as a clone of the Deftbeam repository**, add it as a remote once and
merge the new version's tag:

```bash
git remote add deftbeam <the Deftbeam repository URL>
```

```bash
git fetch deftbeam --tags
```

```bash
git merge --no-commit v1.1.0
```

**If you started from a downloaded zip**, create the `deftbeam` branch once, at the commit where
you added the kit before changing anything (often your first commit):

```bash
git branch deftbeam <that commit>
```

Then, for each new version, replace the branch's files with the new version and merge it. The
zip unpacks into one folder (`deftbeam/` below; use the name yours has); these commands copy its
contents over the repository. `git rm` removes only files git tracks, so your `.env` and
`node_modules` stay put.

```bash
git switch deftbeam
```

```bash
git rm -rq . && unzip -q ~/Downloads/deftbeam-v1.1.0.zip -d ../deftbeam-new
```

```bash
cp -R ../deftbeam-new/deftbeam/. . && rm -rf ../deftbeam-new
```

```bash
git add -A && git commit -m "Deftbeam v1.1.0"
```

```bash
git switch main && git merge --no-commit deftbeam
```

On Windows, run these in Git Bash, or unpack the zip with Explorer and copy the contents of its
`deftbeam` folder over the repository after `git rm -rq .`.

`--no-commit` keeps the merge open even where nothing conflicts, so the steps below (the
migrations above all) happen before it's committed; without it, git commits a conflict-free
merge on its own.

## After merging

1. Resolve conflicts using [Which files are whose](#which-files-are-whose).
2. Run `pnpm install`.
3. Do what the version's upgrade notes say: new environment variables, renamed files, commands.
4. Bring the database up to date (next section).
5. Check everything, then commit the merge:

   ```bash
   pnpm dev:doctor
   ```

   ```bash
   pnpm check && pnpm test:e2e
   ```

6. Restart `pnpm dev` if it was running. Until it restarts, your editor may still show type errors
   for pages the update moved or removed; `pnpm typecheck` and `pnpm build` clear those stale
   types themselves.

## Database migrations

Drizzle applies a migration only if it's **newer** than the last one your database has applied.
So once you've generated migrations of your own, a migration the kit wrote earlier would be
**skipped without an error**, and its tables or columns would be missing.

**If you've never run `pnpm db:generate` yourself**, take the kit's `drizzle/` changes as they are
and run `pnpm db:migrate`.

**If you have migrations of your own**, don't take the kit's migration files. Instead:

1. While the merge is in progress, put `drizzle/` back to your version. This also removes the
   migration files the update added:

   ```bash
   git restore --source=HEAD --staged --worktree -- drizzle
   ```

2. Resolve `src/lib/db/app-schema.ts` (and any other schema file) so it has both your tables and
   the kit's changes.
3. Generate a migration for the kit's schema changes, and apply it:

   ```bash
   pnpm db:generate
   ```

   ```bash
   pnpm db:migrate
   ```

4. Compare the generated SQL with the kit's migration in the new version. If the upgrade notes
   say the kit's migration also changes data (not only the schema), copy those statements into
   your migration before applying it.

Running `pnpm db:generate` once more should then report "No schema changes". In production, the
new migration is applied by `pnpm db:migrate:deploy` like any other ([deployment.md](deployment.md)).
