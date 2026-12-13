---
name: new-feature
description: Add an organization-owned product feature (a table, its pages, actions, limit and tests) the way this kit builds them, starting from `pnpm new:feature` and the Projects example, and finish with the gates passing. Use when asked to add a feature, a new kind of record, a CRUD page or a section of the app that belongs to an organization.
---

# Add a feature

Every product feature here is the Projects example under another name: a table owned by an
organization, queries and actions that check the session themselves, pages under `(app)`, a plan
limit, text in every language and an end-to-end test that another organization's records stay
hidden. The generator does most of it; this skill is the part it can't do and the checks that
prove it's right.

## 0. Before you start

- Read `AGENTS.md` ("Organizations (tenants)", "Interface conventions", "Languages"),
  `docs/design.md`, and the top of `src/features/projects/actions.ts`. They are the rules and
  visual system this feature must keep.
- Pick the name: one lowercase plural word (`reports`); irregular plurals pass `--singular`
  (`pnpm new:feature people --singular person`). Ask if the requirement doesn't say what the
  records are, who may change them, or whether plans limit them.
- The template is `src/features/projects`. Once it's gone (turned into a feature with
  `--replace`, below), copy one of the project's own features with `--from <plural>`
  (`pnpm new:feature reports --from invoices`).

## 1. Generate

```bash
pnpm new:feature reports
```

It copies the table, queries, actions, pages, components and e2e test, adds the route to
`SIGNED_IN_ROUTES` in `src/lib/routes.ts` and the sidebar, its `.created` and `.deleted` events
to `src/lib/events/types.ts`, a limit named after it to `src/config/plans.ts`, and the
messages to every language. Read what it printed: anything under "couldn't be done
automatically" is yours to do by hand. Below, `<name>` is the feature's name (`reports`).

Commit (or ask the person to commit) before running it: it stops on uncommitted changes, so the
feature stays a change of its own. `--force` skips only that check, when the person says to
generate on top of their work. When the name is taken anywhere (a route, a table definition, a
message namespace, a file it would create) it lists every place and writes nothing: pick another
name rather than deleting what's there. Until the feature is committed,
`git checkout -- . && git clean -fd` takes the whole run back; a table it created stays in the
database, and its last lines say how to drop it.

Run without a terminal (as an agent does), it leaves the table for step 2, so the migration is
generated once, with the final columns; the new page fails with `relation "<singular>" does not
exist` until then. In a person's terminal it creates the table itself; pass `--no-migrate` when
running it for them if you'll change the columns before generating.

When the requirement says the Projects example should go (the product has no projects), rename
it instead of copying it: `pnpm new:feature reports --replace projects`. It renames the files,
table, route, limit, events and message keys, and updates the code that uses them. Answer
`pnpm db:generate`'s question that the table was renamed (it needs a terminal: ask the person to
run it if you can't answer prompts), and reword the files it lists as still saying "project".
Run every e2e suite afterwards, not only the feature's: the dashboard, seed and demo changed too.

The copy type-checks as it is (`pnpm typecheck`), which is a good first check. `pnpm check`,
`pnpm typecheck` and `pnpm db:generate` need a `.env` (`pnpm dev:setup` writes one).

## 2. Make it the real feature

The copy still has the Projects fields (`name`, `description`) and rules. Change them all before
running anything against the database:

1. **Columns** in `src/lib/db/app-schema.ts`. Keep `organizationId` (it cascades on delete).
   Then generate the migration **once**, with the final columns: `pnpm db:generate`, then
   `pnpm db:migrate` (Postgres must be up: `pnpm db:up`). Generating before and after a column
   change makes drizzle-kit ask whether a column was renamed, which needs a terminal, and leaves
   two migrations for one new table.
2. **Validation** in `src/features/<name>/schemas.ts`. Error messages are keys in the
   `validation` messages, never text. Reuse a key only when its text fits (some name a number,
   such as "at most 500 characters"); give every text field a maximum length, and ask when the
   requirement doesn't say.
3. **Actions** in `src/features/<name>/actions.ts`. Each one keeps the four steps: **who**
   (`requireOrg()`), **what** (Zod), **allowed** (`hasPermission()` from
   `src/lib/auth/permissions.ts`, usually its `records` statement: `create` to add one, which
   viewers lack, and `update-own` or `manage-any` to change one; and `can()`;
   `requirePermission()` redirects, so it's for pages, not for actions that return an error),
   **write** (filtered by
   `organization.id` from `requireOrg()`, never an ID from the browser). The copied delete rule
   is "its creator or an admin": change it to what the requirement says, in the action **and**
   in the page's `canDelete`. A limit check and its insert share the transaction that locks the
   organization row (`lockOrganization()`, `src/lib/db/locks.ts`). After the write,
   `recordEvent()`.
4. **Queries** in `src/features/<name>/queries.ts`: every one filters by the organization ID.
   A record from another organization is not found (404), never forbidden. The generator put
   the feature in the organization's export like Projects: its line in
   `src/lib/data-export/tables.ts`, its exporter in `organizationExporters`, and the fields in
   `src/features/<name>/export-rows.ts`, which you match to the final columns, leaving out secrets
   and internal IDs (refer to people by email). If the feature also stores data about a person,
   add an account exporter as `docs/privacy-and-data.md` says, "Adding a feature's data".
5. **Components** in `src/features/<name>/components/`: update the create form's fields and delete
   button's text. Delete the copied `form-extensions.ts` unless the feature's form needs tools
   (it's the Projects form's extension point), and its import. Follow `docs/design.md`: reuse
   `Card` (with `shadow-card` and `ring-border/80`), `Badge`, `TextField`, `FormMessage` and
   `ConfirmAction`; every non-search `<form>` sets `noValidate`, shows field-level errors via
   `TextField` (or `<Field data-invalid>` + `aria-invalid` + `<FieldError>` for `Textarea`/selects,
   never raw `<Label>` + `<p className="text-destructive">`), and reserves `<FormMessage tone="error">`
   strictly for form-level/server errors; use semantic tokens only (`bg-cta` with `shadow-cta` for the primary button,
   `bg-primary/10 text-primary` with `fill-primary/15` soft-duotone icons for accent chips,
   `text-success` for completed steps and status dots, `text-primary` for card-header "View all"
   links, `text-muted-foreground` for secondary text — never raw palette colors or hex); use
   `lucide-react` icons (no emojis); keep headings `font-semibold` (`600`) or `font-bold` (`700`)
   for crisp CJK rendering; and put `tabular-nums` on counts, metrics and prices.
6. **Pages** in `src/app/[locale]/(app)/<name>/`: copy the closest page template and width from
   `docs/design.md` (`max-w-4xl` for list/record pages, `grid-cols-[minmax(0,1fr)]` on every grid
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
  by direct URL, and extend the others to the real fields and rules: a member who may not delete
  sees no delete button. The copied limit test counts to the Projects limits; with a higher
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
