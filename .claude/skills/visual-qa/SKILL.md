---
name: visual-qa
description: Walk every page of the running app in a visible browser as each kind of visitor, at desktop and phone width, light and dark, English and Chinese; find what is broken or breaks the interface conventions, fix it at the root, and re-check. Use when asked to test the app visually, do a QA pass, smoke-test the UI, or find and fix UI bugs. Does not test sign-up.
---

# Visual QA pass

You are testing this app the way a careful person would: by using it in a real browser and
looking at every screen. Your job is to find defects a visitor would notice, fix each one at its
cause, and prove the fix in the browser. Passing unit tests are not evidence here; what you saw on
the page is.

## Scope

- **In:** every page under `src/app/[locale]/` except sign-up, every control on it, for each
  visitor in `CLAUDE.md` → "User journeys" who can reach it.
- **Out:** the sign-up form and the email-confirmation flow (covered by `e2e/auth.spec.ts`).
  Never create accounts through the UI; use the seeded account.
- **Out:** real external services. Billing uses `BILLING_PROVIDER=local`, email lands in
  `.outbox/`. If either is configured otherwise in `.env`, stop and say so.

## 1. Set up

1. `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed` (PowerShell; see `CLAUDE.local.md` for this
   machine's Node path). The seed's account and password are in `scripts/seed.mjs`; sign in with
   them and don't repeat them in chat.
2. Start the app with the built-in browser's `preview_start` and the `dev` entry of
   `.claude/launch.json`. Don't run `pnpm test:e2e` at the same time: both share the database and
   the dev server's job runner takes the tests' jobs.
3. Keep `preview_logs` (level `error`) and `read_console_messages` (`onlyErrors`) open as a second
   source of truth: check both after every page. A page that looks fine but logs an error is a
   finding.

## 2. Test matrix

The table is the minimum, not the list of pages. Before starting, list every
`src/app/[locale]/**/page.tsx` in the checkout you're testing (Kitewell Pro and products built from
the kit add pages: activity, API keys, webhooks, single sign-on, ...) and add each one the table
doesn't name to the visitor who can reach it. Reach every page the way people do as well as by
URL: click through every tab of every navigation, since an error can appear only on a client-side
navigation.

Go through the pages in this order. Signed-out pages first, so a broken session doesn't hide
public bugs.

| Visitor           | Pages and actions                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Signed out        | `/`, `/pricing`, `/terms`, `/privacy`, `/sign-in` (wrong password, then right), `/forgot-password` (submit; the link lands in `.outbox/`), `/reset-password` from that link, an unknown path (404), `/dashboard` (must redirect to `/sign-in?callbackUrl=...`), every "Get started" and plan-card link (must go to `/sign-up`, don't fill it in) |
| Signed in, member | `/dashboard`; `/projects`: empty state, create (with an empty name, a too-long name, then valid), open, delete through its confirmation, create past the free limit (3) and read the message; a made-up `/projects/<uuid>` (404, not 403); the sidebar and settings navigation; `/account`: profile, language, password                          |
| Owner             | `/settings/organization` (rename), `/settings/members` (invite an address; it lands in `.outbox/`; revoke it), `/settings/billing`: buy a paid plan through `/billing/local/checkout`, see the limit lift on `/projects`, cancel in `/billing/local/portal`, see access revert                                                                   |
| No organization   | `/organizations/new` (create a second organization), switch between the two, and check that no page shows the other one's data after switching                                                                                                                                                                                                   |
| Signed in, public | `/`, `/pricing`, `/sign-in`: "Get started" and plan cards now lead into the app (see "User journeys"), the header says "Dashboard"                                                                                                                                                                                                               |

The seeded account is an owner. The member row (and an accepted invitation) needs a second account,
which the seed doesn't create; without one, report the member view as not covered rather than
signing up.

Leave destructive account actions (delete account, delete organization) for last. If you run
them, re-run `pnpm db:seed` afterwards; it recreates the account only when it is missing.

## 3. Check every page the same way

For each page, in this order:

1. `get_page_text` / `read_page` first, `screenshot` when layout matters. Reading the tree is
   cheaper and shows missing accessible names. Act through `find` refs and real clicks. Next.js
   keeps visited pages and streamed placeholders in the DOM, hidden, so `javascript_tool` reads and
   clicks can hit an invisible copy: signed-out links on a signed-in page, or a form that "submits"
   as a plain GET. Before calling something a bug from a script, confirm it on screen, and filter
   script queries by `el.getClientRects().length > 0`.
2. Phone width: `resize_window` preset `mobile`, reload, look again; then preset `desktop`. Check
   `document.documentElement.scrollWidth` equals `clientWidth`: a tab row or table that's wider
   than the screen is a bug even when it looks fine in a screenshot of the top of the page.
3. Dark mode: `resize_window` with `colorScheme: "dark"`; look for unreadable text and raw
   palette colours. Switch back to light.
4. Chinese: the same path under `/zh`. Any English left on the page, a raw message key such as
   `projects.title`, or a date in the wrong format is a finding.
5. Errors: server log and browser console, as in set-up step 3.

## 4. What counts as a bug

Judge against the project's own rules, not taste. Each finding names the rule it breaks:

- **Broken:** an error page, an error in the server log or console, a control that does nothing,
  a wrong redirect (compare with the "User journeys" table), data from another organization, a
  stale page after a change, a form still disabled when you come back to it.
- **Security:** a 403 or any hint that another organization's record exists; a page or control an
  admin-only action exposes to a member (`CLAUDE.md` → "Organizations").
- **Conventions** (`CLAUDE.md` → "Interface conventions", "Languages"): no pending state on a
  submit, an error not next to its field, a message that only says "Forbidden", an empty list
  with no next step, two primary buttons in one view, a destructive action without
  `ConfirmAction`, hard-coded text, a control without an accessible name, horizontal scroll or
  clipped text at phone width.

Not a bug: the placeholder marker on terms and privacy, and the dev overlay's own badge when it
lists no issues. Known development-only noise, already looked into: `GET /favicon.ico 404` (the
icon is `/icon.svg`) and React's "Encountered a script tag" console error, which comes from
next-themes' theme script (no fixed release yet).

## 5. Fix loop

For each finding, one at a time:

1. **Reproduce** it twice and write down the exact steps. If it doesn't reproduce, note it as
   flaky with what you saw, and move on.
2. **Find the cause** in the code before changing anything. Read `docs/pitfalls.md` for the area
   first; many symptoms here have a known cause.
3. **Fix the cause, not the symptom**, following `CLAUDE.md` (four-step actions, messages in every
   language, shared components over copies). No `try/catch` that hides an error, no
   `suppressHydrationWarning`, no skipped test.
4. **Prove it** in the browser with the same steps, and on the visitors and widths the change can
   affect.
5. If it took more than one attempt to understand, add it to `docs/pitfalls.md` and its one-line
   rule to `CLAUDE.md` → "Pitfalls".

Stop and ask instead of fixing when the fix would change the tech stack, billing or auth rules,
a database schema, or the behaviour a "User journeys" row describes.

Leave the changes uncommitted unless asked to commit. When done, run `pnpm check`, and say which
gates you could not run (`pnpm build` and `pnpm test:e2e` need the Terminal panel on this machine;
see `CLAUDE.local.md`).

## 6. Report

End with one table, one row per finding, fixed or not:

| #   | Page and visitor | What you saw (steps) | Rule broken | Cause (`file:line`) | Status: fixed / open / flaky / not a bug |
| --- | ---------------- | -------------------- | ----------- | ------------------- | ---------------------------------------- |

Then list what you did not cover and why, the gates you ran with their actual output, and the
gates you didn't run.
