---
name: review-change
description: Review your own change against this codebase's rules before calling it done - tenant boundary, the four steps of a mutation, session reads under Suspense, text in every language, links, design tokens, user journeys, schema, environment variables, events and jobs - then run the gates and report with their actual output. Use at the end of any change to code, before committing, or when asked to review a diff or branch.
---

# Review a change

Passing tests show the code does what it was written to do, not that it follows the rules every
feature here depends on. This is the pass that catches what they miss. Review the diff, not your
memory of it: `git diff` (and `git diff --cached`, or `git diff main...HEAD` on a branch), file by
file. Fix what you find, then run the gates.

## Checks

Go through each one that the diff touches; for each, say "checked" or what you fixed.

1. **Tenant boundary.** Every query on an organization's table filters by the `organization.id`
   that `requireOrg()` returns (`src/lib/auth/organization.ts`), never an ID from the browser
   (form data, a route parameter, a header). A record from another organization is not found
   (404), never forbidden. A new feature has the e2e test for it, like the one in
   `e2e/projects.spec.ts`.
2. **Mutations.** Each Server Action follows the four steps in `src/features/projects/actions.ts`:
   who (`requireOrg()`), what (Zod), allowed (the permission, with `hasPermission()` or
   `requirePermission()` and never a role name, and the plan's limit, with `can()`), write
   (scoped to the organization). A limit check and its insert share one transaction that locks
   the organization row. An action that isn't about one record checks `isStaleTab()`
   (`docs/organizations.md`, "Several tabs"). The action calls `recordEvent()` after the write; a new event type is
   in `src/lib/events/types.ts`.
3. **Session reads.** A page that reads the session or data renders `<Suspense>` with
   `PageSkeleton` (`src/components/page-skeleton.tsx`) around an async component that does the
   reading. Marketing pages read no session or cookie at all, not even inside `<Suspense>`: it
   makes the whole page render on every request (`docs/pitfalls.md`).
4. **Text.** No interface text in code: every string a person sees is a message key, in every
   language's folder under `src/i18n/messages/`, with the same placeholders and tags, and no
   dots in keys. Dates, numbers and prices go through the formatters (`docs/i18n.md`).
5. **Links and navigation.** Client code imports `Link`, `useRouter` and `usePathname` from
   `src/i18n/navigation.ts`. A link styled as a button uses `buttonVariants`, not
   `<Button render={<Link />}>`. Context changes (sign-out, switching organization) use
   `navigateWithFullReload()`.
6. **Interface.** Follows the closest page template and width in `docs/design.md`; existing pieces
   reused (`src/components/`, `BrandMark`, `ConfirmAction`, `Card` and `SettingsSection` with
   `shadow-card` and `ring-border/80`, the Projects feature); every non-search `<form>` sets
   `noValidate`, shows a pending state, renders field-level errors through `TextField` or
   `<Field data-invalid>` + `aria-invalid` + `<FieldError>` (never raw `<Label>` +
   `<p className="text-destructive">`), and uses one top `<FormMessage>` strictly for
   form-level/server results (never for a single visible field's validation error); one primary button (`bg-cta`, `shadow-cta`) per view,
   with `primary` (`fill-primary/15` soft-duotone) for brand/selected/icons, `text-success` for
   completed steps, `bg-success` for status dots, and `text-primary` for card-header "View all" links; headings
   use `font-semibold` (`600`) or `font-bold` (`700`) for crisp CJK rendering; sidebar count badges
   use `SidebarMenuBadge` outside `<Link>` and return `null` when zero; every control has an
   accessible name; semantic Tailwind tokens only (`bg-cta`, `bg-primary`, `text-muted-foreground`),
   never raw palette colors (`bg-blue-600`) or hex; `lucide-react` icons only (no emojis),
   `tabular-nums` on counts/metrics/prices, `cursor-pointer` on custom interactive elements; every
   `grid` holding lists, cards, tabs or tables (including `CardContent`) uses
   `grid-cols-[minmax(0,1fr)]` with `min-w-0 flex-1` + `truncate` on long row text; never stack two
   paginated lists vertically (switch between them with links in a `<nav>`, the current one marked
   `aria-current`, never `role="tab"`); long lists pair a `compact` header pager with a full bottom
   `<Pagination anchor="..." />`, and a tall table sits in `TableScrollFrame`
   (`src/components/table-scroll-frame.tsx`: bounded on desktop, natural scroll on mobile).
   Multi-field records use a `<table>` (not left-stacked multi-line `<ul>` leaving desktop
   whitespace); unbounded logs and growing directories have server pagination
   (`pageWindow(page, total, size)` — `page` first) plus URL-driven filters preserved across search
   and pagination, `scroll={false}` on in-page filter/tab `<Link>`s, and no stale row-cap copy
   (e.g. `(the last 200)`). If `src/config/theme.ts` or `src/app/palettes.css`
   changed, `src/config/__tests__/theme.test.ts` passes contrast for all palettes.
7. **Who can reach it.** For each new or changed page, link and button, decide what each visitor
   in `AGENTS.md`'s "User journeys" sees: signed out, signed in without an organization, member,
   admin or owner. A new way in (an email link, a button on a public page) gets an entry in
   `docs/user-journeys.md`, and an e2e test when where it leads depends on who's visiting. New signed-in route prefixes
   are in `src/lib/routes.ts`.
8. **Schema.** A table change has its migration from `pnpm db:generate`, committed. A new table
   has a line in `src/lib/data-export/tables.ts`. Auth schema changes went through
   `pnpm auth:generate` first (`AGENTS.md`, "Auth and sessions").
9. **Environment.** A new variable is in `src/lib/env/schema.ts` and `.env.example`, documented
   inline, and in CI's `env` if the app requires it. No secret in the code or the repository.
10. **Outside origins.** Anything a page loads from another site has its origin in
    `src/lib/security/csp-sources.ts`.
11. **Jobs.** Job code is safe to run twice, takes the organization ID from when it was queued,
    and imports no `server-only` module.
12. **Code.** Comments say why, not what; no dead code, TODOs or unexplained `any`; server code
    logs with `createLogger()`, not `console`. A bug that took more than one attempt to
    understand is added to `docs/pitfalls.md` and its one-line rule to `AGENTS.md`.
13. **Requirements and bugs.** If the project keeps a product requirements document (prd.md in
    docs/product) and the change alters what the product must do (a feature added, changed or
    dropped; a limit; who may do what), the requirement is updated there and its change-log row
    added, in this change. If it keeps a bug register (bugs.md in docs/qa) and the change fixes
    a bug in it, the bug's row has its new status, fix, regression test and prevention.
14. **Defaults and absence.** A call that handles security (a cipher, a cookie, a token, a
    redirect, a header) states its security options rather than relying on the library's
    defaults (`authTagLength` on an AES-GCM decipher, a cookie's flags). A server or build file
    refuses what it wasn't written for: an unknown host is dropped, a container runs as a
    non-root user, a GitHub Action is pinned to a commit. A header or cookie that must not be
    sent has a test that it isn't (`e2e/security.spec.ts` checks `X-Powered-By`).
15. **Every mention, every copy.** A rename (a file, a setting, a page, a command) or a changed
    number (a limit, a period, an amount) updates every mention in the same change: search the
    docs, skills, messages and tests for the old one. A slot component (one listed
    in `src/features/extensions.ts`) reads what it needs and renders nothing when it doesn't
    apply; it never calls a guard that redirects, such as `requireOrg()`, which belongs to layouts
    and pages (`docs/pitfalls.md`).

## Gates

Run them in this order and stop at the first that fails; fix it and start again from the top.

1. `pnpm check` (typecheck, lint, format check, unit tests).
2. The e2e specs of what the diff reaches (needs `pnpm db:up`; on its own database, not while a
   `pnpm dev` runs on its port): the changed area's (`pnpm test:e2e e2e/<feature>.spec.ts`), plus
   the specs shared code adds (`README.md`, "What to run while developing"). Name them in the
   report.
3. Only when the owner asks for a full test (a release, a deployment, "test everything"):
   `pnpm build` and every e2e suite (`pnpm test:e2e`, `pnpm test:e2e:no-billing`, and any other
   `test:e2e:*` in `package.json`). Otherwise the report says the full suite wasn't run. CI runs
   it on pull requests and pushes to `main`; a push to any other branch isn't tested.
4. For a change people see: look at the running page signed out and signed in, at desktop and
   phone width, in every language (the `visual-qa` skill does the full pass).
5. When the diff touches sign-in, sessions, encryption, headers, uploads, deployment files or
   workflows: the security scans in `docs/security.md` ("Security scans"), locally.

## Report

- What changed and why, one line per file group.
- Each check above that applied, with what you fixed.
- The gates' actual output (the summary lines), and anything you couldn't run and why. Never
  write "should pass".
