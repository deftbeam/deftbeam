---
name: visual-qa
description: Test every page of the running app (Deftbeam or Deftbeam Pro) in a visible browser as each kind of visitor, at desktop and phone width, light and dark, English and Chinese, reached both by URL and by clicking through the navigation; run the same audit script on every page, fix what breaks the project's rules at the root, and report a coverage table with no gaps. Use when asked to test the app visually, do a QA pass, smoke-test the UI, or find and fix UI bugs. Does not test sign-up.
---

# Visual QA pass

You are testing this app the way a careful person would, with one difference: you are not allowed
to rely on noticing things. Every page gets the same mechanical checks, every check leaves a mark
in a coverage table, and the pass is finished only when that table has no empty cells. Passing unit
tests are not evidence here; what the browser showed is.

These rules exist because earlier passes missed real bugs. Each rule below names the miss it
prevents; don't drop one because it seems slow.

## 0. Which product, which checkout

Missed before: a pass tested the open-source checkout while the user was looking at Deftbeam Pro,
whose extra pages (activity, API keys, webhooks, single sign-on) were never opened.

- Name the checkout you're testing and why in your first message. If the user has more than one
  (`CLAUDE.local.md` lists them) and didn't say which, ask; a screenshot's paths, tabs or file
  names usually tell you.
- If a dev server for that checkout is already running (often the user's own on port 3000), use
  it: Next.js refuses a second `next dev` in the same folder, and restarting someone else's server
  is their call. Otherwise start one ("Tools" below).
- Never copy files between Deftbeam and Deftbeam Pro. A fix to shared code is written in each
  checkout by hand, with identical lines so the later merge is clean.

## Tools

The steps below say what to do, not which tool does it. With your agent's browser tools:

| Step                          | Claude Code (desktop app)                           | Other agents (Antigravity, Codex, ...): their own browser, or Playwright                  |
| ----------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Start or reuse the dev server | `preview_start` with `.claude/launch.json`          | `pnpm dev` in a background terminal                                                       |
| Load a page by URL            | `navigate`                                          | `page.goto()`                                                                             |
| Run `audit.js`                | `javascript_tool` with the file's whole contents    | `page.evaluate(contents)`: the file is one expression                                     |
| Phone width, dark mode        | `resize_window` (preset `mobile`, `colorScheme`)    | `page.setViewportSize({ width: 375, height: 812 })`, `page.emulateMedia({ colorScheme })` |
| Click, fill, find             | `find` / `read_page` refs, `computer`, `form_input` | `page.getByRole()`, `page.getByLabel()`                                                   |
| Server errors                 | `preview_logs`                                      | the dev server's output                                                                   |
| Screenshot                    | `computer` (`screenshot`)                           | `page.screenshot()`                                                                       |

Without a browser the pass can't be done: say so and stop rather than judging from the source.

## 1. Inventory before testing

Missed before: the plan was a fixed list of the kit's pages, so pages it didn't name were never
visited.

1. Glob `src/app/[locale]/**/page.tsx` in the checkout. Every file is a row; a dynamic segment
   (`[id]`) gets a real record's ID and a made-up one.
2. For each row, write down who can reach it (signed out, signed in without an organization,
   member, admin/owner; `AGENTS.md` → "User journeys"), every navigation that leads to it (sidebar,
   settings tabs, header, buttons, emails), and its forms and destructive actions.
3. Copy this table into your working notes and fill it as you go. A cell is `pass`, a finding
   number, or `not covered: <reason>`; it is never empty or "probably fine".

| Page | Visitor | Full load | Clicked to | 375px | Dark | /zh | Actions tried |
| ---- | ------- | --------- | ---------- | ----- | ---- | --- | ------------- |

Out of scope: the sign-up form and email confirmation (covered by `e2e/auth.spec.ts`); never
create accounts through the UI. `pnpm db:seed` creates an account for each role in its organization
(the roles and credentials are in `scripts/seed.mjs`, never repeated in chat): sign in as each,
and a cell without one says `not covered: <reason>`. Billing must be
`BILLING_PROVIDER=local` and email `EMAIL_TRANSPORT=outbox`; if not, stop and say so.

## 2. Code sweep before the browser

Missed before: a whole class of bug was visible in the source in one search, but only looked for
page by page. Run these searches over `src/` first, with your search tool (on Windows,
PowerShell 5.1 drops the `"` in a pattern passed to `git grep`, which then silently finds
nothing); every hit is a candidate to open in the browser, not yet a finding.

| Search for                                                                                                                     | Why                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `render={<Link` or `render={<a` on a `Button`                                                                                  | Base UI's `Button` must render a real `<button>`; a link styled as a button is `<Link className={buttonVariants()}>`   |
| `aria-label="[A-Z]`, `title="[A-Z]`, `sr-only">[A-Z]` in `src/components`                                                      | English that screen readers announce in every language                                                                 |
| `from "next/link"`, or `useRouter`/`usePathname` from `next/navigation`, in client code                                        | Links lose the language prefix (a `refresh()`-only router is fine)                                                     |
| a `grid` container (page root or `CardContent`) without `grid-cols-[minmax(0,1fr)]` that holds a list, card, tab row, or table | Long emails/URLs or wide children grow the track past 375px and clip the right edge on a phone                         |
| `-(red                                                                                                                         | blue                                                                                                                   | green | indigo | emerald | orange | slate | gray | zinc)-[0-9]`or raw`#` hex in UI | Breaks light/dark mode and `src/config/theme.ts` palette switching (exceptions: `opengraph-image.tsx`, `theme.ts`) |
| Inline emojis used as UI icons                                                                                                 | Replace with `lucide-react` icons or `BrandMark` per `docs/design.md`                                                  |
| `role="search"` or `method="get"` on a `<form>` without `action="#`                                                            | Each search reloads at the page's top, above whatever sits over the results (`docs/design.md`)                         |
| `<select>` / `NativeSelect` whose options map over people, members or staff                                                    | Fine at ten, unusable at ten thousand: a search box that asks the server for the first matches                         |
| `<form` without `noValidate` (other than `role="search"` / `method="get"`)                                                     | Browser-native validation tooltips follow OS language and bypass the app's error styling (`docs/design.md`)            |
| `text-destructive` on a `<p>` or `<span>` next to an `<Input>` / `<Textarea>` without `FieldError` / `aria-invalid`            | Hand-rolled field error loses the red label, red border and `aria-describedby` (`TextField` or `<Field data-invalid>`) |

## 3. The same checks on every page

For each row of the inventory:

1. **Load it twice**: once by URL (a full load), once by clicking to it from another
   page through the real navigation. Missed before: errors that only happen on a client-side
   navigation. Once per pass, also switch language from the header's menu on a signed-in page and
   back: that client navigation replaces the root layout, which no other click does.
2. **Run `audit.js`** after each load: read `audit.js` beside this file and run its whole contents
   in the page unchanged ("Tools"). It waits for the page, then reports:
   - `devIssues`: every issue in the Next.js dev overlay, read from the overlay itself. Missed
     before: the browser console said "No console logs" while the overlay showed 3 issues. The
     overlay is the source of truth; also glance at the server's output for server errors.
   - `overflow`: anything wider than the screen. Missed before: a screenshot of the top of the
     page looked fine while the page was 720px wide on a 375px phone.
   - `unnamedControls`, `rawMessageKeys`, `englishLeft` (on `/zh`), `primaryButtons`.
   - `clippedText`: a button, link, badge, label or card figure whose words run out of it. Missed
     before: "Try Business free for 14 days" spilled out of its plan card in English only, at four
     cards side by side; the pass had checked phone width and Chinese, where the text was shorter.
     And "US$5,651.83" ran out of a stat card five to a row: check with real-sized figures.
   - `dialogsWithoutClose`: run it again with each dialog open. Missed before: no dialog had a
     close button, and no check looked inside one.
3. **Repeat at 375px** (then reload) and in **dark mode**, running the audit again; then go back
   to desktop width and light.
4. **Repeat under `/zh`**. `englishLeft` lists English text; names, emails and other content
   people typed are not findings, interface text is. The other way round, a sample person or
   company with a Chinese name is a finding (proper names stay the same in every language,
   `docs/i18n.md`), and so is a label whose Chinese names a different thing than its English
   (the theme tab read 更换品牌, "rebrand"): read each label against what it does.
5. **Look**: one screenshot per page and width, for what a script can't judge (overlapping,
   unreadable or misaligned things). Verify the active `theme.palette` tokens (`--primary`,
   `--cta`, `shadow-cta`, `shadow-card`) are applied (if a CSS token change is missing, delete
   `.next/dev` and restart), CJK headings render true `600`/`700` bold rather than falling back to
   `400`, signed-in pages show clear 3-layer separation (white sidebar, cool-slate `bg-muted/85`
   canvas, lifted white cards), `BrandMark` and cards stay crisp in light and dark mode, and
   numbers/prices align cleanly (`tabular-nums`).
6. **Act**: submit each form empty, invalid and valid; open each destructive action's
   confirmation; follow each link to where "User journeys" says it should lead. In each dialog
   with a form, type something and click outside it: it must stay open with what was typed
   (missed before: a stray click lost a half-written project). Each action that gives access
   (a role, a plan, an invitation) must ask first, naming who and what (missed before: an admin
   role was given on the first click, a mistyped email one keystroke from the wrong person).
7. **Look as someone new would.** The checks above test the project's rules; a person also
   expects things no rule names. Missed before: the owner found, by using the app, that a success
   message was grey and easy to miss and that a plan's price per member first appeared on the
   payment provider's page. For each page ask, and note a finding where the answer is no:
   - Is the result of each action noticed (its color and place), not only present?
   - Before anything leaves the app (checkout, a provider's page, an email), does the person see
     what will happen and what it costs?
   - Does a list hold more than one page of rows somewhere in the pass (seed or create them), and
     does the longest label in each language fit at the narrowest width where it shows?
   - Coming back a second time (already subscribed, already invited, already holding what the
     page sells), does the page offer what makes sense then?

   Missed later, by the same owner, all with every check above passing:
   - Is something announced only once (a toast, a notice) also findable after it's gone (a
     count, a list)? A demo email's notice went by and left no way back to the email.
   - Is the page's main result (copy, download, export, buy) reachable from where the person
     is? A tool's copy and download buttons sat on its third tab only.
   - Does a search, a filter or a page change keep the person at the results, with nothing
     unrelated stacked above them? Summary figures above a user search pushed it down, and each
     search jumped back to the top.
   - Does a list show one row per thing the person recognizes, with machine values written as
     people write them? One laptop showed as seven "Chrome · Windows" rows (one per sign-in), and
     an address as `0000:0000:…`.
   - Does a field stand out from the surface it sits on, in light and dark? A search box with no
     background disappeared into a tinted page.
   - Do public pages claim only what the docs say, and do screenshots and mock-ups show the
     product as it is now? A card credited one payment provider with a method both offer; a
     hero showed an old drawing of the app.

Act through roles, labels and real clicks. Next.js keeps visited pages and streamed
placeholders in the DOM, hidden, so a hand-written `querySelector` can hit an invisible copy; the
audit script already filters those out.

## 4. What counts as a bug

Judge against the project's rules, not taste. Each finding names the rule it breaks:

- **Broken**: any `devIssues` entry; a server error; an error page; a control that does nothing; a
  wrong redirect ("User journeys"); data from another organization; a stale page after a change; a
  form still disabled when you come back to it.
- **Security**: a 403 or any hint that another organization's record exists; an admin-only page or
  control a member can reach (`AGENTS.md` → "Organizations").
- **Conventions** (`AGENTS.md` → "Interface conventions", "Languages"): any `overflow`,
  `unnamedControls` or `rawMessageKeys`; interface text in `englishLeft`; more than one entry in
  `primaryButtons` (pricing-plan cards are the one accepted exception); no pending state on a
  submit; a non-search form without `noValidate`; a field error shown in a top `FormMessage` banner
  or missing the red label and border (`TextField` / `<Field data-invalid>` + `aria-invalid` +
  `<FieldError>`); a message that only says "Forbidden"; an empty list with
  no next step; a destructive or access-giving action without a confirmation; a form dialog that
  closes on a click outside; any `clippedText` or `dialogsWithoutClose`.
- **Expectations** (step 7): each one a finding, marked as such; one that changes what the product
  does is a question for the owner, not a fix.

Every `devIssues` entry is a finding. There is no allowlist: an error that seems to come from a
library is a finding until it is fixed here or traced to a library bug with no workaround, and
then it needs the user's agreement before it's ignored. Missed before: "Encountered a script tag"
was waved through twice as next-themes noise "with no fix"; it had a cause in this code (see
`docs/pitfalls.md`) and a ten-line fix.

Also not findings: `GET /favicon.ico 404` in development (the icon is `/icon.svg`), and the
placeholder marker on the terms and privacy pages.

## 5. Fix loop

For each finding, one at a time:

1. **Reproduce** it twice and write down the steps. If it doesn't reproduce, mark it flaky with
   what you saw.
2. **Find the cause** before changing anything; read `docs/pitfalls.md` for the area first. If
   the code sweep's patterns would have found it, it's a class: search for every other instance.
3. **Fix the cause**, following `AGENTS.md`. No `try/catch` that hides an error, no
   `suppressHydrationWarning`, no skipped test.
4. **Keep the server compiling.** After every edit, load a page that uses the file and run the
   audit; a `Build Error` or `Runtime Error` in `devIssues` means fix it before anything else.
   Missed before: a broken save left the user's own dev server failing until they restarted it.
5. **Prove it**: rerun the audit on every page that uses the changed file (a shared component or
   layout means every page under it), at each width it can affect.
6. If it took more than one attempt to understand, add it to `docs/pitfalls.md` and its one-line
   rule to `AGENTS.md` → "Pitfalls"; if it's a pattern, add it to the code sweep in section 2.

Stop and ask instead of fixing when the fix would change the tech stack, billing or auth rules, a
database schema, or what a "User journeys" row describes.

Leave changes uncommitted unless asked. When done, run `pnpm check`, and say which gates you
couldn't run (a machine's quirks are in `CLAUDE.local.md`).

## 6. Report

The pass is done only when every inventory cell is filled. Report, in this order:

1. The checkout and server you tested, and the code-sweep hits with what each turned out to be.
2. The coverage table from section 1. Name every `not covered` cell and its reason up front, so
   gaps are seen, not discovered later by the user.
3. One row per finding, fixed or not:

| #   | Page and visitor | What you saw (steps) | Rule broken | Cause (`file:line`) | Status: fixed / open / flaky / not a bug |
| --- | ---------------- | -------------------- | ----------- | ------------------- | ---------------------------------------- |

4. The gates you ran, with their actual output, and the ones you didn't.
