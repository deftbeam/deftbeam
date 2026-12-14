# Contributing to Deftbeam

Thanks for helping improve Deftbeam. Bug reports, fixes, documentation and focused improvements
are all welcome.

## Set up

You need Node.js 22.22.2+, 24.15+ or 26+ (`engines` in `package.json`), pnpm (`corepack enable` installs the pinned version) and Docker running.

```bash
pnpm install
pnpm dev:setup
pnpm dev
```

Then sign in at http://localhost:3000 as **demo@example.com** / **demo-password**. No external
accounts are needed: email goes to `.outbox/` and billing uses the built-in local provider. If
something doesn't work, `pnpm dev:doctor` checks the setup and explains each fix; the
[README](README.md#troubleshooting) covers common problems.

## How the code is written

The rules for code in this repository live in [AGENTS.md](AGENTS.md) (domain model, tenant
boundary, billing, languages, extension points and conventions; AI coding agents read it too), the
map of the code in [docs/architecture.md](docs/architecture.md), and the pages in [docs/](docs/). Please read the parts that cover the area you're changing, and
[docs/pitfalls.md](docs/pitfalls.md) for traps already hit, before you start.

## Quality gates

A change is ready when all of these pass with zero errors:

```bash
pnpm check        # typecheck, lint, format check, unit tests
pnpm build
pnpm db:up
pnpm test:e2e     # builds the app and runs the end-to-end tests
```

The same checks run on GitHub Actions for every pull request.

## Pull requests

- Keep each pull request small and focused on one change; open an issue first for larger ones.
- Add or update tests with the change: unit tests in a `__tests__/` folder beside the code
  (`*.test.ts`), end-to-end tests in `e2e/`.
- Update the docs page and the "Unreleased" section of [CHANGELOG.md](CHANGELOG.md) when the
  change is visible to people using Deftbeam.
- Every text a user sees goes in every language's messages file in `src/i18n/messages/`.

## Licensing of contributions

Deftbeam is MIT licensed (see [LICENSE](LICENSE)). By submitting a contribution, you agree that it
is licensed under the same MIT license (inbound = outbound); there is no contributor agreement to
sign. Contributions may also be included in Deftbeam Pro, the commercial edition of Deftbeam.
