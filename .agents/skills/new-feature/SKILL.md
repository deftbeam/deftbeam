---
name: new-feature
description: Add an organization-owned product feature (a table, its pages, actions, limit and tests) the way this kit builds them, by copying the Projects example and adding its line to each shared list, and finish with the gates passing. Use when asked to add a feature, a new kind of record, a CRUD page or a section of the app that belongs to an organization.
---

# Add a feature

Every product feature here is the Projects example under another name: a table owned by an
organization, queries and actions that check the session themselves, pages under `(app)`, a plan
limit, text in every language and an end-to-end test that another organization's records stay
hidden. This skill copies it by hand, names every shared list the new feature joins (with the
test that fails when a line is missing), and the checks that prove it's right.

## 0. Before you start

- Read `AGENTS.md` ("Organizations (tenants)", "Interface conventions", "Languages"),
  `docs/design.md`, and the top of `src/features/projects/actions.ts`. They are the rules and
  visual system this feature must keep.
- Pick the name: a lowercase plural (`reports`) and its singular (`report`). Below, `<name>` is
  the plural and `<singular>` the singular. Ask if the requirement doesn't say what the records
  are, who may change them, or whether plans limit them.
- Commit (or ask the person to commit) before starting, so the feature is a change of its own and
  `git status` shows exactly what it added.
- The template is `src/features/projects`. Once the project has removed or renamed it (below),
  copy the closest feature of the project's own the same way.

## 1. Copy the example

Copy these, renaming files, identifiers, routes and message keys from `project`/`projects` to
`<singular>`/`<name>` (`Project` → `Report`, `projectExport` → `reportExport`,
`countProjects` → `countReports`, `/projects` → `/reports`):

- `src/features/projects/` → `src/features/<name>/`: actions, queries, schemas, export and
  export rows (with its test), components. Leave out `form-extensions.ts` and its import unless
  the feature's form needs tools: it's the Projects form's extension point.
- `src/app/[locale]/(app)/projects/` → `src/app/[locale]/(app)/<name>/`: the list page and the
  `[id]` page.
- `e2e/projects.spec.ts` → `e2e/<name>.spec.ts`.

Then add the feature's line to each shared list, next to the Projects one. The last column is
what fails when the line is missing:

| File                                  | Add                                                                                                                                                                   | Caught by                                                                                                                                                                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/db/app-schema.ts`            | a `<singular>` table like `project`, with its `organizationId`                                                                                                        | `pnpm typecheck` (the queries use it)                                                                                                                                                                   |
| `src/lib/data-export/tables.ts`       | `{ table: "<singular>", in: ["organization"] }`                                                                                                                       | `src/lib/data-export/__tests__/tables.test.ts`                                                                                                                                                          |
| `src/features/extensions.ts`          | `<singular>Export` in `organizationExporters`                                                                                                                         | `src/lib/data-export/__tests__/exporters.test.ts`                                                                                                                                                       |
| `src/lib/routes.ts`                   | `"<name>"` in `SIGNED_IN_ROUTES`                                                                                                                                      | `src/__tests__/signed-in-routes.test.ts`                                                                                                                                                                |
| `src/config/navigation.ts`            | a `/<name>` entry in `NAV`                                                                                                                                            | `src/__tests__/signed-in-routes.test.ts`                                                                                                                                                                |
| `src/lib/events/types.ts`             | `"<singular>.created"`, `"<singular>.updated"` and `"<singular>.deleted"` in `EVENT_TYPES`, `"<singular>"` in the target types                                        | `pnpm typecheck` (the actions record them)                                                                                                                                                              |
| `src/config/plans.ts`                 | a `<name>` limit in `Limits` and in every plan                                                                                                                        | `pnpm typecheck` (the actions read it)                                                                                                                                                                  |
| `src/i18n/messages/<locale>/app.json` | from `core.json`, renamed: the `projects` messages as `<name>`, `shell.nav.projects` and `validation.projectNameTooLong` (which `schemas.ts` uses), in every language | `pnpm typecheck` (a `<name>` key or `shell.nav` label missing from English; the `validation` key shows raw on the form) and `src/i18n/__tests__/messages.test.ts` (other languages, keys defined twice) |

The messages go in `app.json`, the project's own file that kit updates never touch; the kit's
text stays in `core.json`. A namespace copied without renaming it is defined twice, which
`messages.test.ts` refuses. `pnpm check`, `pnpm typecheck` and `pnpm db:generate` need a `.env`
(`pnpm dev:setup` writes one).

Don't generate the migration yet: step 2 changes the columns first, then generates it once.

### When Projects should go instead

When the requirement says the product has no projects, rename the example rather than copy it:
move the three locations above, rename the identifiers, the table, the route, the limit, the
events and the message keys in place (`core.json` too: they are the kit's, so a later kit update
that changes them conflicts there), then:

- `pnpm typecheck` lists every code reference to the old names; `git grep -n -i project` finds
  the rest, in `src/app/[locale]/(app)/dashboard/` and `(app)/layout.tsx`, the billing page and
  pricing cards, `scripts/seed.mjs`, `scripts/seed-volume.mjs` (and its test), `src/features/demo/`
  and other e2e specs. Some hits are another sense of the word (a Sentry project): leave those.
- `pnpm db:generate` asks whether the table was renamed: answer that it was, or it drops the table
  and its rows. It needs a terminal: ask the person to run it if you can't answer prompts.
- Run every e2e suite afterwards, not only the feature's: the dashboard, seed and demo changed too.

## 2. Make it the real feature

The copy still has the Projects fields (`name`, `description`) and rules. Change them all before
running anything against the database:

1. **Columns** in `src/lib/db/app-schema.ts`. Keep `organizationId` (it cascades on delete).
   Start an index with every foreign key, and continue the organization's with the columns the list
   sorts by, as `project` does: the first page is then read in order, not sorted.
   Then generate the migration **once**, with the final columns: `pnpm db:generate`, then
   `pnpm db:migrate` (Postgres must be up: `pnpm db:up`). Generating before and after a column
   change makes drizzle-kit ask whether a column was renamed, which needs a terminal, and leaves
   two migrations for one new table.
2. **Validation** in `src/features/<name>/schemas.ts`. Error messages are keys in the
   `validation` messages, named with `validationKey()` (`@/lib/forms`), never text. Reuse a key only when its text fits (some name a number,
   such as "at most 500 characters"); give every text field a maximum length, and ask when the
   requirement doesn't say.
3. **Actions** in `src/features/<name>/actions.ts`. Each one keeps the four steps: **who**
   (`requireOrg()`), **what** (Zod), **allowed** (`hasPermission()` from
   `src/lib/auth/permissions.ts`, usually its `records` statement: `create` to add one, which
   viewers lack, and `update-own` or `manage-any` to change one; and `can()`;
   `requirePermission()` redirects, so it's for pages, not for actions that return an error),
   **write** (filtered by
   `organization.id` from `requireOrg()`, never an ID from the browser). Keep the form's
   `<ShownOrganizationField />` and the create action's `isStaleTab()` check. The copied rule
   for changing and deleting one is "its creator or an admin": change it to what the requirement
   says, in the actions' `changeableProject()` (renamed) **and** in the page's `canChange`.
   A limit check and its insert share the transaction that locks the
   organization row (`lockOrganization()`, `src/lib/db/locks.ts`). After the write,
   `recordEvent()`.
4. **Queries** in `src/features/<name>/queries.ts`: every one filters by the organization ID.
   A record from another organization is not found (404), never forbidden. Step 1 put the
   feature in the organization's export like Projects: its line in
   `src/lib/data-export/tables.ts`, its exporter in `organizationExporters`, and the fields in
   `src/features/<name>/export-rows.ts`, which you match to the final columns, leaving out secrets
   and internal IDs (refer to people by email). If the feature also stores data about a person,
   add an account exporter as `docs/privacy-and-data.md` says, "Adding a feature's data".
5. **Components** in `src/features/<name>/components/`: update the fields of the form, which
   adds and edits a record, and the delete button's text. Follow `docs/design.md`: reuse
   `Card` (its shadow and edge are built in), `Badge` (`success`, `warning`, `info` or `destructive` for a status), `TextField`, `TextareaField`, `FormMessage` and
   `ConfirmAction`; every non-search `<form>` sets `noValidate`, shows field-level errors via
   `TextField` and `TextareaField` (or `<Field data-invalid>` + `aria-invalid` + `<FieldError>` for selects,
   never raw `<Label>` + `<p className="text-destructive">`), and reserves `<FormMessage tone="error">`
   strictly for form-level/server errors; use semantic tokens only (`bg-cta` with `shadow-cta` for the primary button,
   `bg-primary/10 text-primary` with `fill-primary/15` soft-duotone icons for accent chips,
   `text-success` for completed steps and status dots, `text-primary` for card-header "View all"
   links, `text-muted-foreground` for secondary text — never raw palette colors or hex); use
   `lucide-react` icons (no emojis); keep headings `font-semibold` (`600`) or `font-bold` (`700`)
   for crisp CJK rendering; and put `tabular-nums` on counts, metrics and prices.
6. **Pages** in `src/app/[locale]/(app)/<name>/`: copy the closest page template and width from
   `docs/design.md` (a list takes the app layout's, a record `max-w-3xl`;
   `grid-cols-[minmax(0,1fr)]` on every grid
   holding lists, cards, tabs or tables — including `CardContent` — and `min-w-0 flex-1` + `truncate`
   on long row text). Design lists for 200+ rows, not 3: use `<Table>` for multi-field records
   (never a left-aligned 3-line stacked `<ul>` in a wide card) and two-column `justify-between` rows
   for object directories; add URL-driven GET search/filters for unbounded or growing lists
   (preserving active filters in forms and `<Pagination params={...} />`) and put `scroll={false}`
   on in-page filter/tab `<Link>`s. Never stack two paginated lists vertically (use URL-driven Tabs); pair a
   `compact` header pager with a bottom `<Pagination anchor="..." />` and `<TableScrollFrame>`
   (`src/components/table-scroll-frame.tsx`, desktop bounded scroll with sticky header and natural
   scroll on phones); use `<PageHeader>` (`src/components/page-header.tsx`) for the page's top
   heading and action row. The exported page renders `<Suspense fallback={<PageSkeleton />}>` around
   the async part that reads the session and data. The list comes first; the form opens in a
   `Dialog` from the page's one primary button (`bg-cta`); an empty list says so and points to the
   next step; destructive actions go through `ConfirmAction`. Pick the feature's own `lucide-react`
   icon for the empty state and the sidebar entry (`NAV` in `src/config/navigation.ts`);
   both start as the Projects icon. If adding a sidebar count badge, place it in `SidebarMenuBadge`
   outside the `<Link>` and return `null` when zero.
7. **Text** in `src/i18n/messages/<locale>/app.json` for every language (the project's own
   messages file, which kit updates never touch; the kit's text stays in `core.json`). The copies in languages
   other than English still talk about projects: translate them. Read the copied texts for ones
   that no longer fit (a "name" message on a field called title). Keys never contain dots.
8. **The limit** in `src/config/plans.ts`: set it per plan (the copy starts from the
   Projects values). To show it on the pricing cards, add a line to `highlights` in
   `src/features/billing/components/pricing-plans.tsx`. Settings > Billing and the dashboard show
   only the kit's own limits; add the new one there only if the requirement asks.

Anything the page loads from another origin needs that origin in
`src/lib/security/csp-sources.ts`.

## 3. Tests

- Keep the copied test in `e2e/<name>.spec.ts` that another organization's record is not found
  by direct URL, and extend the others to the real fields and rules: a member who may not change
  a record sees no Edit or Delete. The copied limit test counts to the Projects limits; with a higher
  limit, create the records in the database first rather than through the form, so the test
  stays within 60 seconds.
- Add unit tests, in a `__tests__/` folder beside the code, for any logic beyond plain reads and
  writes.
- E2E locators find elements by role and name: every control needs an accessible name.

## 4. Done when

- `pnpm check` passes (typecheck, lint, format, unit tests).
- `pnpm test:e2e e2e/<name>.spec.ts` passes, including the "not found" test. Not while a
  `pnpm dev` runs on its port: Playwright would test that server instead.
- The pages were looked at signed in as a member and as an admin, at phone width, in light and dark
  mode, and in each language (`visual-qa` has the full pass). Members see no admin-only controls.
  If you can't run the app, say so: passing tests don't show the page reads well.
- Report what you ran and its output, and what you didn't run.

## Mistakes to avoid

- A page without its own `<Suspense>` logs "uncached data" on every visit (`docs/pitfalls.md`).
- A query or action that uses an organization ID sent from the browser: filter by
  `organization.id` from `requireOrg()` only.
- Input ids built from the field name break a page with two forms: use `useId()`.
- After a change, a prefetched `<Link>` back to the list can show stale data: leave with a full
  load (`<a>`), as the pitfalls say.
- Raw Tailwind palette colors (`bg-blue-600`), hex literals, or emoji icons break light/dark mode
  and theme switching: use semantic tokens (`bg-cta`, `bg-primary`, `shadow-card`) and `lucide-react`
  icons per `docs/design.md`.
- Hand-rolled field errors (`<Label>` + `<Input>` + `<p className="text-destructive">`), missing
  `noValidate` on a `<form>`, or putting a single field's validation error in a top `<FormMessage>`
  banner break visual and locale consistency: follow `docs/design.md` ("Forms and validation").
