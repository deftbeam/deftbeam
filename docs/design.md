# Design system

How every screen in this app looks and behaves: the tokens, the type and spacing scales, the
components to reach for, and a template for each kind of page. Read it before building or
restyling a screen; `AGENTS.md` → "Interface conventions" holds the rules, this page holds the
values. When the code and this page disagree, the code in `src/app/globals.css` and
`src/components/` is right and this page gets fixed in the same change.

## Principles

1. **Calm, content first.** Neutral surfaces, one accent color, little decoration. The person's
   data (their projects, members, plan) is the loudest thing on the page.
2. **Brand and action stay distinct.** `primary` marks brand identity, links, focus rings, active
   items, icons and the current plan; `cta` marks the one primary button per view (it matches
   `primary` in single-color palettes and contrasts with it in dual-tone palettes like
   `datapulse`). Neither is used as large background decoration.
3. **The same thing looks the same everywhere.** A page header, a linked card, an empty list or a
   status badge has exactly one look (the templates below). A new feature copies them; it doesn't
   invent a near-copy.
4. **Tokens only.** Colors and elevation come from CSS variables (`bg-cta`, `bg-primary`,
   `text-muted-foreground`, `shadow-card`, `shadow-float`), never from Tailwind's palette
   (`bg-blue-600`) or hex in components. Light, dark and theme switching then come for free.
5. **Works at 375px, in Chinese, with a keyboard.** Every screen is checked at phone width, in both
   languages and with focus rings visible before it's done.

## Color

Tokens are defined in [`src/app/globals.css`](../src/app/globals.css) (shared neutrals and the
base `"ocean"` palette) and [`src/app/palettes.css`](../src/app/palettes.css) (selectable brand
palettes, light and dark), in OKLCH, and exposed to Tailwind as `bg-*`, `text-*`, `border-*`,
`ring-*`. Pick a palette in [`src/config/theme.ts`](../src/config/theme.ts) (`theme.palette`),
which sets `<html data-palette="...">` at render time.

Neutrals stay "soft slate": a faint cool tint (hue 262, chroma ≤ 0.02) with soft-slate body text
(`0.27`) and lifted dark cards (`0.27` on `0.23`), so neither theme feels heavy. Each palette sets
a brand color (`primary`) for links, focus rings, icons, selected states and charts, plus an
action color (`cta`) for the primary button. Single-color palettes (`indigo`, `ocean`, `emerald`,
`graphite`, `violet`, `rose`, `amber`, `teal`) let `cta` follow `primary`; dual-tone palettes
(`datapulse`, `salespro`) give primary buttons a distinct high-contrast color.

| Token                            | Role                                                                    |
| -------------------------------- | ----------------------------------------------------------------------- |
| `background` / `foreground`      | the page and its body text                                              |
| `card`, `popover`                | raised surfaces: cards, menus, dialogs                                  |
| `primary` / `primary-foreground` | links, selected states, accent icons, focus rings, brand marks          |
| `cta` / `cta-foreground`         | the one primary button per view (`Button` default variant)              |
| `primary/10`                     | the chip behind an accent icon (`bg-primary/10 text-primary`)           |
| `secondary`                      | `secondary` buttons, neutral badges (role, status)                      |
| `muted` / `muted-foreground`     | quiet bands (`bg-muted/30`), hover rows; secondary text, hints, meta    |
| `accent`                         | hover and highlighted items in menus (used by the shadcn/ui primitives) |
| `destructive`                    | delete buttons, errors, the `past_due` badge                            |
| `success`, `warning`, `info`     | form feedback tones, status badges, setup checkmarks                    |
| `border`, `input`                | dividers and card edges; form-field edges                               |
| `ring`                           | follows `primary`, at half strength: `ring-ring/50`                     |
| `sidebar-*`                      | the app sidebar only                                                    |
| `chart-1`…`chart-5`              | charts; `chart-1` is the main series                                    |

Contrast: text/background pairs in every palette meet WCAG AA (4.5:1) in both light and dark mode,
the primary button's label, the `success`, `warning` and `info` badges and `destructive` text on its
own tint (up to `bg-destructive/15` on cards, dialogs and the canvas, `/10` on `bg-muted`) included,
also while hovered. For a status, use a `Badge`
instead of writing `bg-warning/12 text-warning`: on its own tint the plain color is too pale to read
in light mode.
[`src/config/__tests__/theme.test.ts`](../src/config/__tests__/theme.test.ts) checks all ten
palettes on every `pnpm test` run.

### Switching or adding a palette

Edit [`src/config/theme.ts`](../src/config/theme.ts):

- `theme.palette`: switch between `"datapulse"` (default), `"salespro"`, `"indigo"`, `"ocean"`,
  `"emerald"`, `"graphite"`, `"violet"`, `"rose"`, `"amber"` and `"teal"`.
- `theme.radius`: switch corner rounding between `"sharp"` (`0.5rem`), `"modern"` (`0.75rem`,
  default) and `"soft"` (`1.25rem`). The logo's tile (`BrandMark`) has its own corners for each,
  a share of its size, so it never turns into a circle.
- `theme.heroLayout`: switch the landing page hero between `"centered"` (default, with the framed
  product preview below) and `"split"` (two columns).

Changing `theme.palette` updates the web app, dark mode, `/icon.svg`
([`src/app/icon.svg/route.ts`](../src/app/icon.svg/route.ts)), the social preview
([`src/app/opengraph-image.tsx`](../src/app/opengraph-image.tsx)) and transactional emails
([`src/lib/email/templates/action-email.tsx`](../src/lib/email/templates/action-email.tsx))
automatically. To add a new custom palette, add its light/dark OKLCH block in `palettes.css` and
its light hex values in `PALETTES` in `src/config/theme.ts`, then run `pnpm test` to verify
contrast.

## Typography

One family, Geist (`font-sans`, loaded in `src/app/[locale]/layout.tsx`), with Geist Mono for code.
Headings use `font-heading` (the same family, kept separate so a brand can swap it). Weight does
the work: `font-bold` for hero titles and dashboard stat numbers, `font-semibold` (`600`, so CJK
fonts render true semibold instead of falling back to `400`) for section and card headings,
`font-medium` for labels and item names, regular for body.

| Role                             | Classes                                                                                  | Where                              |
| -------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------- |
| Marketing hero title (`h1`)      | `font-heading text-4xl font-bold tracking-tight text-balance sm:text-5xl`                | home, demo                         |
| Marketing page title (`h1`)      | `font-heading text-4xl font-semibold tracking-tight`                                     | pricing, blog, changelog           |
| Marketing section title (`h2`)   | `font-heading text-3xl font-semibold tracking-tight`                                     | home sections                      |
| Legal or long-form title (`h1`)  | `font-heading text-3xl font-semibold tracking-tight`                                     | terms, privacy                     |
| App page title (`h1`)            | `font-heading text-2xl font-semibold`                                                    | every page under `(app)`           |
| Card-form title (`h1` in a card) | `font-heading text-xl font-semibold` inside `CardTitle`                                  | sign-in, setup, local checkout     |
| Card title                       | `CardTitle` (no extra classes)                                                           | settings sections, dashboard cards |
| Lead paragraph                   | `text-lg text-pretty text-muted-foreground`                                              | under a marketing hero             |
| Body (app)                       | `text-sm`                                                                                | everything in the app              |
| Body (marketing)                 | the default `text-base`                                                                  | public pages                       |
| Secondary text                   | `text-sm text-muted-foreground`                                                          | descriptions, usage, hints         |
| Meta                             | `text-xs text-muted-foreground`                                                          | dates, authors, counts             |
| Big number                       | `text-2xl tabular-nums` on `CardTitle`, `text-3xl font-semibold tabular-nums` for prices | dashboard stats, plan cards        |

Rules: one `h1` per page; headings don't skip levels; long titles get `text-balance`, paragraphs
`text-pretty`; metrics, counts, prices and table numbers get `tabular-nums` so digits align cleanly.
Never set a fixed width or `truncate` on translated text without a `title` or a wrapping fallback:
Chinese strings are shorter and English ones longer, and both must fit.

## Spacing and layout

Tailwind's 4px scale. Use these steps and no others for layout; component internals keep their
own.

| Gap               | Use                                              |
| ----------------- | ------------------------------------------------ |
| `gap-1`           | a title and its one-line description             |
| `gap-2`           | an icon and its label; items in a tight list     |
| `gap-3`           | buttons in a row, cards in a list                |
| `gap-4`           | fields in a form, cards in a grid                |
| `gap-6`           | the blocks of an app page (header, cards, lists) |
| `gap-8`… `gap-10` | the blocks of a marketing section                |

Page widths, by kind of page. The app layout already centers its pages at `max-w-[1600px]` with
`px-4 py-6 sm:px-6 lg:px-8 lg:py-8` around them; a page that should be narrower centers itself with
`mx-auto` and a `max-w-*`, and gives its `PageSkeleton` the same width.

| Kind of page                         | Width                    | Example                    |
| ------------------------------------ | ------------------------ | -------------------------- |
| Dashboard, a feature's list          | none: the app layout's   | `/dashboard`, `/projects`  |
| A feature's record                   | `max-w-3xl`              | `/projects/[id]`           |
| Settings (menu and sections)         | none: the app layout's   | `/settings/*`              |
| A single form in a card              | `w-full max-w-sm`        | sign-in, new organization  |
| Marketing: grids                     | `max-w-6xl px-4 sm:px-6` | the home page's features   |
| Marketing: hero                      | `max-w-4xl`              | the home page's top        |
| Marketing: text, FAQ, call to action | `max-w-3xl`              | pricing teaser, FAQ, legal |

A page-level grid's column is `grid-cols-[minmax(0,1fr)]` whenever it can hold something wide (a
tab row, a table), or the whole page scrolls sideways on a phone (`docs/pitfalls.md`). Marketing
sections are separated by `border-t` and padded `py-20` (the hero `py-20 sm:py-28`); every other
section may take the quiet band `bg-muted/30`.

## Surfaces, radius and elevation

- **Radius:** controlled by `theme.radius` (`0.75rem` / 12px for `"modern"` by default). Buttons
  and inputs use `rounded-lg`, cards and linked tiles `rounded-xl`, hero preview and bento feature
  cards `rounded-2xl`, badges are pills. Nothing is square.
- **Edges:** a `Card` draws its edge with `ring-1 ring-border/80` (dark `ring-foreground/10`),
  not a border. Anything that should look like a card but isn't one (a linked tile) draws its
  own, `ring-1 ring-foreground/10`. `border-*` classes on a card do nothing: to mark one, use `ring-2 ring-primary` (the
  current plan does).
- **Elevation:** cards carry the soft layered `shadow-card` token, primary buttons carry the colored
  glow `shadow-cta`, and the landing page's framed product preview carries `shadow-float`. Menus,
  dialogs and sheets keep the shadows their shadcn/ui primitives give them.
- **Page ground:** signed-in pages sit on `bg-muted/50` in light mode (set once in the `(app)`
  layout), lifting pure-white cards and sidebar cleanly off the cool-slate canvas; in dark mode the
  page is `background` and cards are already a step lighter. Public and sign-in pages stay on
  `background`; marketing heroes may add the subtle `.hero-ambient` top radial wash and
  `.text-brand-gradient` headline highlight (never on app pages).
- **Dividers:** `divide-y` in lists, `Separator` between groups, `border-t` between marketing
  sections.

## Components

Reach for these first; they already have the states, the accessible names and the dark theme.

| Need                             | Use                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The main action of a view        | `Button` (default variant, `bg-cta text-cta-foreground`): exactly one per view                                                                                                                                                                                                                                                                      |
| Other actions                    | `Button variant="outline"` (standalone), `"ghost"` (in toolbars, "View all"), `"secondary"` rarely                                                                                                                                                                                                                                                  |
| Brand logo mark                  | `BrandMark` (`src/components/brand-mark.tsx`): reads the active `primary` token; never inline a hand-drawn brand SVG or emoji                                                                                                                                                                                                                       |
| A destructive action             | `ConfirmAction` (`src/components/confirm-action.tsx`) with a `destructive` button                                                                                                                                                                                                                                                                   |
| Access given or taken away       | A confirmation first, naming who gets or loses what (a role, a plan, an invitation), also when a picker or checkbox makes the change (`MemberActions`): one slip shouldn't change who can do what                                                                                                                                                   |
| A link that looks like a button  | `<Link className={buttonVariants(...)}>`; `<a>` for a download                                                                                                                                                                                                                                                                                      |
| A form opened from the page      | `Dialog` from the page's primary button (`NewProjectDialog`); it ignores clicks outside, so a stray click keeps what was typed (`disablePointerDismissal={false}` only for a dialog with nothing to lose, such as an image preview), and stays open while its form's `SubmitButton` waits for the answer                                            |
| A field and its error            | `TextField` / `TextareaField` + `useFieldErrorText()` (`src/components/text-field.tsx`); `<Field data-invalid>` + `aria-invalid` + `<FieldError>` (`src/components/ui/field.tsx`) for selects/custom controls (never raw `<Label>` + `<p className="text-destructive">`); form-level result only: `FormMessage` (`src/components/form-message.tsx`) |
| A form sent from the browser     | `useFormSubmit(schema, send)` (`src/hooks/use-form-submit.ts`) for a form that calls `authClient` from `onSubmit`: field errors, the failure text and `pending`, as in `ProfileForm`; a Server Action's form uses `useActionState` instead                                                                                                          |
| A quick result                   | `toast.success(text)` (`src/components/ui/sonner.tsx`): "Saved", "Invitation sent"; bottom right (along the bottom on phones), gone in 4 s, with a close button                                                                                                                                                                                     |
| A panel opened from a button     | `Popover` (`src/components/ui/popover.tsx`) when it holds more than a list of actions, such as the notification bell; `DropdownMenu` is for actions only, since a menu's keyboard and screen reader behavior doesn't allow other controls in it                                                                                                     |
| A search over a list             | `SearchForm` (`src/components/search-form.tsx`): a GET form, so the search is in the URL; the page's other filters in `params` (kept by the search and by Clear, which shows only while there's a query), `anchor` for the results                                                                                                                  |
| Filters with a few choices       | `FilterPills` (`src/components/filter-pills.tsx`): links, so a filter is in the URL; `value`, `options` and `href(value)`, usually `buildHref()` with the page's other filters                                                                                                                                                                      |
| Tabs between a page's lists      | `LinkTabs` (`src/components/link-tabs.tsx`): links, so the tab is in the URL, each with its list's `count`; above the lists, the search beside it                                                                                                                                                                                                   |
| How much of a limit is used      | `UsageBar` (`src/components/usage-bar.tsx`) under the numbers: amber from 80%, red only over the limit; `tone` where the numbers don't say it (used up, but credits remain)                                                                                                                                                                         |
| One choice of a few, at once     | `SegmentedControl` (`src/components/segmented-control.tsx`): radio buttons side by side that change what the page shows, as the billing interval on the plan cards; not kept in the URL or saved                                                                                                                                                    |
| An empty list                    | `EmptyState` (`src/components/empty-state.tsx`): `variant="dashed"` with an icon and the next step for an empty collection; the compact default for no matches                                                                                                                                                                                      |
| A list's URL                     | read with `parseSearchParams()` (a Zod schema, a `.catch()` per field), links from `buildHref()` (`src/lib/url/search-params.ts`); a search term in SQL: `ilike(column, contains(term))` (`src/lib/db/search.ts`), never `%${term}%`                                                                                                                |
| A page's top heading             | `PageHeader` (`src/components/page-header.tsx`): optional back link, `h1` title, description/status and right-aligned actions that wrap cleanly on phones                                                                                                                                                                                           |
| A tall table or list (200+ rows) | `TableScrollFrame` (`src/components/table-scroll-frame.tsx`): bounds height on desktop (`lg:`) with a sticky `<thead>`, scrolls horizontally on narrow screens without breaking sticky positioning on nested `Table` wrappers, and keeps natural page scrolling on phones                                                                           |
| A long list                      | `<Pagination>` under it (`src/components/pagination.tsx`), the query reading one `pageWindow()` (`src/lib/url/paging.ts`), as on Projects and Settings > Members (`listMembers()`)                                                                                                                                                                  |
| A link in the sidebar            | `SidebarLink` (`src/components/sidebar-link.tsx`): icon, label, tooltip when collapsed, current page marked, and the drawer closed after a tap                                                                                                                                                                                                      |
| A status or role                 | `Badge`: `success` (active, paid, delivered), `warning` (needs attention soon), `destructive` (failed, blocked), `info` (in progress, on trial), `secondary` (neutral: a role, a count, off)                                                                                                                                                        |
| A notice on a page               | `Alert` (`destructive` for errors)                                                                                                                                                                                                                                                                                                                  |
| A topic on a settings page       | `SettingsSection` (`src/components/settings-section.tsx`); destructive actions in one `tone="danger"` section of `DangerAction` rows                                                                                                                                                                                                                |
| Loading                          | `PageSkeleton` as the page's Suspense fallback; `Skeleton` for one control                                                                                                                                                                                                                                                                          |
| Going to another page            | nothing to do: `NavigationProgress` (`src/components/navigation-progress.tsx`, in the root layout) shows a bar along the top once a link or `router.push()` takes longer than a moment; a form's button shows its own spinner                                                                                                                       |
| Pending                          | the button disabled, with `Spinner` before its label: `SubmitButton` (`src/components/submit-button.tsx`), as it is in a `<form action>`, with `pending` where the form submits from `onSubmit`                                                                                                                                                     |
| Icons                            | `lucide-react` only (never emojis as UI icons; `aria-hidden` when decorative): `size-4` inline, `size-5` in lists/tiles, `size-8` empty; add `fill-primary/15` on active/accent icons (`fill-success/15` on done checks) for soft-duotone depth                                                                                                     |

### Patterns with exact classes

**Linked card**, a tile that opens something (dashboard stats, the projects list). The whole tile
is the link; hover tints the ring with the accent, keyboard focus shows the ring:

```tsx
// A Card inside a link
<Link href={href} className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
  <Card className="h-full transition-shadow group-hover:ring-primary/40">…</Card>
</Link>

// A plain tile in a list
<Link
  href={href}
  className="block h-full rounded-xl bg-card p-4 wrap-anywhere ring-1 ring-foreground/10 transition-shadow outline-none hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
>
  <p className="font-medium">{name}</p>
  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{description}</p>
  <p className="mt-3 text-xs text-muted-foreground">{meta}</p>
</Link>
```

**Linked row**, an item in a list inside a card (setup steps, demo lists):
`flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted`, with a trailing
`ArrowRightIcon` in `text-muted-foreground` when it leads somewhere.

**Accent icon chip**, an icon that introduces a feature or stat:

```tsx
<span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
  <Icon className="size-5 fill-primary/15" aria-hidden />
</span>
```

**Semantic status dot**, an active row marker in dashboard/recent lists (replaces repetitive muted
folder icons):

```tsx
<span aria-hidden className="size-2 shrink-0 rounded-full bg-success ring-4 ring-success/15" />
```

**Card header link**, a "View all" action in a card header (echoes the brand accent instead of dull
gray): `buttonVariants({ variant: "ghost", size: "sm", className: "font-medium text-primary hover:bg-primary/10 hover:text-primary" })`.

**App sidebar micro-widgets** (`src/features/shell/components/app-sidebar.tsx`, streamed via
`<Suspense>` from `(app)/layout.tsx`):

- Header plan pill (`bg-primary/10 text-primary`) beside `site.name`, hidden in collapsed icon mode.
- Grouped primary navigation inside one `<SidebarMenu aria-label={t("mainNavigation")}>` with
  `<li role="presentation">` group headings (`Workspace`, `Developers` when developer settings links
  exist, `Organization` for Members / Billing / Settings, and `Platform` when `userMenuLinks`
  applies); active items tint with `bg-primary/10 font-semibold text-primary` and `fill-primary/15`
  icon fill, with longest-prefix matching so only one entry is active at a time.
- Record count badges use `SidebarMenuBadge` **outside** the `<Link>` (so link accessible names stay
  pure for E2E) and render `null` when zero.
- Footer quota card shows real plan usage (`used / limit`) with a `UsageBar`.

**Bento feature card**, a marketing capability tile (`rounded-2xl` with `shadow-card` and an accent
icon chip):

```tsx
<div className="rounded-2xl bg-card p-6 shadow-card ring-1 ring-foreground/8 transition-shadow hover:ring-primary/35">
  {/* Accent icon chip, then font-medium title and text-sm text-muted-foreground description */}
</div>
```

**Empty state**, a list with nothing in it, saying so and pointing to the next step:

```tsx
<div className="grid justify-items-center gap-2 rounded-lg border border-dashed p-10 text-center">
  <Icon className="size-8 text-muted-foreground" />
  <p className="font-medium">{t("empty")}</p>
  {mayCreate && <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>}
</div>
```

**Lists, tables, and filters** — design every list for 200+ rows, not 3 seed rows:

- **Layout choice (no right-side void):** Multi-field records (logs, members, data tables) use
  `<Table>` (`src/components/ui/table.tsx`) with `whitespace-nowrap tabular-nums` on timestamps
  and `whitespace-normal` on long details — never a left-aligned 3-line stacked `<ul>` inside a
  wide desktop card. Object directories use two-column `flex items-center justify-between` rows
  (primary info left, badges/dates/actions right).
- **When to filter:** Unbounded time-series lists need URL-driven GET filters (type/status +
  `from`/`to` dates) from day one. Growing directories need search (`?q=`) and high-signal status
  pills; preserve active filters in hidden `<input>`s and `<Pagination params={...} />`. Skip
  filters on small, plan-capped lists (< 15 items).
- **In-page UX & copy parity:** Put `scroll={false}` on in-page filter/tab `<Link>`s so switching
  never jumps to the top; pair desktop bounded scroll (`lg:max-h-[28rem] lg:overflow-y-auto`,
  sticky `<TableHeader>`) with natural scroll on phones; when replacing a fixed `limit(N)` with
  `pageWindow(page, total, size)`, remove stale `(the last N)` copy in every language.

## Page templates

Copy the closest one. Each app page also wraps its content in `<Suspense fallback={<PageSkeleton />}>`
(`AGENTS.md` → "Auth and sessions").

**App list page** (`src/app/[locale]/(app)/projects/page.tsx`): header row with the title, a usage
line and the primary button; then the list or its empty state.

```tsx
<div className="grid grid-cols-[minmax(0,1fr)] gap-6">
  <PageHeader
    title={t("title")}
    description={t("usage", …)}
    actions={/* the primary button, or at the limit an outline link to the plans, or nothing for viewers */}
  />
  {/* the list (`grid gap-3 sm:grid-cols-2 lg:grid-cols-3` of linked tiles) or the empty state */}
</div>
```

**Long lists, pagination & responsive scrolling** (prevent marathon scrolling and mobile overflow):

- **Never stack two paginated lists vertically on one page.** Separate distinct collections (such as
  Users and Organizations) with URL-driven Tabs (`?tab=...`, showing counts and auto-switching to
  the matching tab on search), so paging one list never bounces the user back over another. Use
  `LinkTabs` (`src/components/link-tabs.tsx`), as Settings > Members does for its pending
  invitations.
- **Dual pagination + anchor scroll.** Pair a compact header pager
  (`<Pagination compact anchor="section-id" ... />` inside `CardHeader`) with the full bottom
  `<Pagination anchor="section-id" ... />` (clickable page numbers + `Page X of Y`). Passing
  `anchor` scrolls directly to the list container (`scroll-mt-20`) instead of jumping to `y = 0`.
  A plain GET search or filter form does the same with `action="#section-id"`: without it, each
  search reloads at the page's top, above whatever sits over the list.
- **Desktop bounded scroll, mobile natural flow.** Wrap long list rows in
  `min-w-0 lg:max-h-[calc(100vh-20rem)] lg:min-h-64 lg:overflow-y-auto lg:pr-1` so desktop keeps
  search, tabs, and pagination in view while phones keep native single-axis scrolling (never nested
  scrollbars on mobile).
- **Prevent mobile grid blowout.** Every `grid` holding lists, cards, tabs, tables, emails or URLs
  (including `CardContent`) uses `grid-cols-[minmax(0,1fr)]`, and every flex row gives its text
  column `min-w-0 flex-1` with `truncate` on long strings.

**App record page** (`projects/[id]`): `PageHeader` with the record's name, `backHref` to the list
and its actions on the right (`outline`, destructive through `ConfirmAction`), then its content in
`Card`s. Edit opens the form that adds a record, filled in (`EditProjectDialog`, `ProjectForm`).

**Dashboard**: `PageHeader` with the welcome title, organization name, and the view's one primary
button (`NewProjectDialog`, or an `outline` link to `/settings/billing` at the plan limit); setup
steps with `bg-primary/10` progress
pill and `text-success` completed rows (`fill-success/15` check icon, never dull gray
`line-through`); a `grid gap-4 sm:grid-cols-3` of linked stat cards (`font-bold tabular-nums`,
sized to the card, not the screen: `@container` on the card and `text-2xl @[13rem]:text-3xl
whitespace-nowrap` on the figure, so "US$5,651.83" fits five to a row; round money to whole units
there and put the exact amount in `title`,
optional `<Badge variant="success">` status pill, soft-duotone icon chips); then cards of recent
items with semantic status dots and a `text-primary` "View all" link in the card header.

**Settings** (`settings/*`): the settings layout gives the contextual `SettingsHeading` and
`SettingsNav`: Members, Billing and `"developers"` links live directly in the primary sidebar (and
hide the secondary menu on Billing / developer pages so tables and plan grids get full width);
`SettingsNav` shows `General` plus remaining `"organization"` and `"security"` links with 16px
`lucide-react` icons (`icon?: SettingsIconName`), and hides itself when only `General` remains
(`lg:has-[nav]:grid-cols-[12rem_minmax(0,1fr)]`). A page that another feature adds goes in
`organizationSettingsLinks` with its `group` and `icon`. The page is `grid gap-6` of
`SettingsSection`s, one per topic: title and what it's for (or who may change it) on the left,
controls on the right, stacked when the card is narrow. Fields are as wide as their content
(`max-w-sm` for a name) with the button under them. The last section is `tone="danger"`: one
`DangerAction` row per action, "Delete" in the `destructive` button and actions that harm no one
else ("Leave") in `outline`. A page that is a list (members) or plan cards (billing) keeps `Card`s
and lists: two columns are for settings, not tables.

```tsx
<div className="grid gap-6">
  <SettingsSection title={t("general")} description={t("generalDescription")}>
    <RenameOrganizationForm name={organization.name} />
  </SettingsSection>
  <SettingsSection title={t("dangerZone")} tone="danger">
    <div className="divide-y">
      <DangerAction title={t("delete")} description={t("deleteHint")}>
        <DeleteOrganizationButton … />
      </DangerAction>
    </div>
  </SettingsSection>
</div>
```

**Single form** (sign-in, setup, local checkout): a `Card` `w-full max-w-sm`, centered by its
layout, with the `h1` inside `CardTitle` and a one-line `CardDescription`.

**Marketing section**:

```tsx
<section aria-labelledby="id" className="border-t">
  <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6">
    <div className="grid gap-2 text-center">
      <h2 id="id" className="font-heading text-3xl font-semibold tracking-tight">
        …
      </h2>
      <p className="text-muted-foreground">…</p>
    </div>
    …
  </div>
</section>
```

Calls to action on public pages go through `StartLink` or `PricingPlans` (`AGENTS.md` →
"Marketing and SEO"); prices always through `PricingPlans` or `formatPrice()`.

## States

Every interactive element has all of these, and the shared components already do:

- **Hover and pointer:** a surface tint (`hover:bg-muted`) or, on tiles, the accent ring
  (`hover:ring-primary/40`), with `cursor-pointer` on clickable tiles and custom controls. Never
  opacity: it fades the text too.
- **Focus:** `focus-visible:ring-3 focus-visible:ring-ring/50`, never removed without a
  replacement.
- **Disabled and pending:** `disabled:opacity-50` (built into `Button`); pending adds `Spinner`.
- **Forms and validation (one style everywhere):**
  - Put `noValidate` on every non-search `<form>` (including dialogs and `ConfirmAction`). Never let
    browser-native HTML5 tooltips show: they follow the browser's OS language instead of the route
    locale and break visual consistency.
  - **Field-level errors** (missing or invalid input on a visible field) always render through
    `TextField` or `TextareaField` (`src/components/text-field.tsx`), or for a `NativeSelect` / custom
    control through `<Field data-invalid>` + `<FieldLabel>` + control with `aria-invalid` and
    `aria-describedby` + `<FieldError>` (`src/components/ui/field.tsx`). Every invalid field turns
    its label red, its border red, and shows the message directly beneath it. Never hand-roll
    `<Label>` + `<Input>` + `<p className="text-destructive">`.
  - **Form-level errors** (wrong credentials, permission refused, server/network failure,
    cross-field conflict) always render in ONE `<FormMessage tone="error">` at the top of the form.
    Never put a single visible field's validation error in a top `<FormMessage>` banner, including
    inside confirmation dialogs that collect required input.
- **Editing one saved name:** Save stays off until the value differs from the saved one
  (`useSavedValue()`, `src/hooks/use-saved-value.ts`), so the button confirms the save next to it.
  The result is still a toast; never a second message for the same save.
- **Done:** a result that needs no reading ("Saved", "Invitation sent", "Password changed") is a
  toast. One that must stay where it happened (check your inbox, a payment still being confirmed,
  a declined invitation) is a `FormMessage` in its tone: `success`, `info`, `warning` or `error`.
  A toast is gone in seconds: anything the person may want afterwards (an email that arrived, a
  file that's ready) also leaves a trace they can find again, such as a count on a link or an
  entry in a list.
- **Empty, view-only, at a limit:** said in words on the page (the projects page shows all three);
  a hidden button is never the only signal.
- **Motion:** only `transition-colors` / `transition-shadow` and the primitives' own enter and exit
  animations. Nothing moves the layout after load (`docs/pitfalls.md`).

## Phone width, dark mode and languages

- At 375px: header rows wrap (`flex flex-wrap … gap-3`), grids drop to one column, the app header
  moves the language and theme controls into the account menu, nothing scrolls sideways.
- Touch targets are at least 32px tall (`Button`'s `sm`; its default is 36px); use
  `size="lg"` (40px) for the main call to action on public pages.
- Dark mode needs nothing per component when only tokens are used. Check both themes anyway:
  `primary/10` chips, `bg-muted/30` bands and rings are the places where a mistake shows.
- Every string is a message in every language (`docs/i18n.md`); check each new screen in `/zh` for
  wrapping and alignment, not just in English.

## Before a screen is done

- [ ] It follows the closest page template and its width.
- [ ] One primary button (`bg-cta`); other actions `outline` or `ghost`; destructive ones through
      `ConfirmAction`.
- [ ] Only semantic tokens (`grep` the diff for `-(red|blue|green|indigo|emerald|orange|gray|slate|zinc)-[0-9]`
      and `#`).
- [ ] `lucide-react` icons only (no emojis), `BrandMark` for brand identity, `tabular-nums` on
      metrics/counts/prices.
- [ ] Hover, focus, pending, error and empty states all present.
- [ ] Every non-search `<form>` sets `noValidate`; field errors use `TextField`, `TextareaField` or
      `<Field data-invalid>` + `aria-invalid` + `<FieldError>`, and `<FormMessage tone="error">` is
      reserved for form-level errors only.
- [ ] Figures fit their card at the largest real value, with the cards as narrow as they get
      (five to a row, 375px); form fields stand out from the surface under them.
- [ ] Searches, filters and pagers keep the person at the results (an anchor), and nothing
      unrelated sits above a list pushing it down: summaries get a page of their own.
- [ ] The screen's main result (copy, download, export, buy) is reachable from every view of it,
      not only one tab.
- [ ] A picker or filter over people searches the server once there can be many; a list shows one
      row per thing people recognize, machine values written as people write them.
- [ ] Sample people and companies keep their names in every language; each label in `/zh` names
      the same thing as in English.
- [ ] If `src/config/theme.ts` or `src/app/palettes.css` changed,
      `pnpm test src/config/__tests__/theme.test.ts` passes WCAG AA contrast for every palette.
- [ ] Checked at 375px and desktop, light and dark, English and Chinese, signed out and signed in
      where both can reach it (the `visual-qa` skill does the full pass).
