# Changelog

What each Deftbeam version changes, and what to do when you update to it. Read the **upgrade
notes** before merging a new version; [docs/updating.md](docs/updating.md) explains how to bring
one into your customized copy.

## Unreleased

### Added

- **A background job can be queued in a database transaction:** `enqueue(job, data, { tx })` saves the job
  together with your change, or neither, so a server that stops in between loses nothing.
  `dequeue()` takes back a job queued with an `id` (`docs/jobs.md`).
- **Bars for what the plan allows:** the dashboard's Members and Projects cards, the sidebar and Settings > Billing
  show how much of the limit is used, amber from 80% and still amber at the limit, which is nothing wrong; red only
  over it, as after a downgrade. Billing also counts the projects, and says in words when a limit is reached and what
  to do. A plan without a limit shows no bar. `UsageBar` (`src/components/usage-bar.tsx`) takes any number and limit of
  yours, and a `tone` where the numbers alone don't say it.
- **Subscribing early costs none of the free days left:** an organization given a plan by hand (`grantedPlan` in
  `src/lib/billing/extensions.ts`) that subscribes to it, or to a smaller one, pays for the first time when the given
  days end; until now it was charged at once, or after the plan's own trial, and lost the rest. Settings > Billing and
  the plan cards say so. The free days overlap a trial and aren't added to it. A subscriber who switches to a plan
  they still have for free is told before paying, and the free days don't move along to a bigger plan than the one
  given. Upgrade note: `PricingPlans` takes `freeDays` (days per plan, from
  `trialDaysFor()`, which now takes the grant) instead of `trialEligible`.
- **Manage billing opens the payment provider's page in a new tab**, so the app stays open beside it: not every
  provider's page has a link back. When it can't open, the billing page says that, no longer that a checkout failed. The billing page is read again when you return to it. `PortalLink`
  (`src/features/billing/components/portal-link.tsx`) and `/api/billing/portal` do it. Upgrade note: a test of yours that
  clicks the "Manage billing" button looks for a link, and goes on in the new tab.
- **Tabs that look like tabs:** `LinkTabs` (`src/components/link-tabs.tsx`) switches between the lists of one page, with
  each list's count and the choice in the URL. Settings > Members uses it in place of small underlined links.
- **"See plans" becomes "Contact sales"** where only a plan your sales team sells has the feature: `UpgradeAction`
  (`src/features/billing/components/upgrade-action.tsx`) reads that from `config/plans.ts`. Upgrade note: the message
  `projects.seePlans` is now `plans.seePlans`.
- **The editor completes validation messages:** `validationKey()` in `src/lib/forms.ts` names a key of the `validation`
  messages, and `pnpm typecheck` refuses one that doesn't exist. Plain strings in your schemas keep working.
- **Members a page at a time, with search:** Settings > Members is a table of 25 members a page (member,
  joined, role), searchable by name or email (`?q=`, `?page=`). It used to load and list everyone at once.
  Upgrade note: `listMembers()` moved from `src/features/organizations/queries.ts` to `members.ts`; it takes
  the search and the page, and returns `{ rows, all, total, page, pages }` instead of an array.
- **Pending invitations have their own tab**, 25 to a page and searchable by email (`?tab=invitations`): the full
  list used to stand under the members. Each tab shows its count, and a search that only an invitation matches
  opens that tab. Upgrade note: `listOpenInvitations()` takes the search and the page and returns
  `{ rows, all, total, page, pages }` instead of an array, its rows without `status`, and `openInvitations()` is gone, as the query leaves
  expired ones out itself. A test of yours that reads the invitations opens the tab first.
- **Projects can be searched** by name or description (`?q=`), with the page links keeping the search.
  `listProjects()` and `countProjects()` take the search as an optional last argument.
- **`Table` and `Checkbox` components** (`src/components/ui/`), used by Settings > Members, the
  notification preferences and the analytics setting; `Checkbox` replaces the browser's own.
- **A page with every notification:** `/notifications`, from "View all" in the bell, lists them 25 to a page,
  by unread and by type. The bell only ever showed the newest 20, so older unread ones counted in its
  badge couldn't be opened. The bell itself is a panel of limited height now, with "Mark all as read" at
  the top and an "Unread" view ([docs/notifications.md](docs/notifications.md)). Upgrade note: if you changed
  `notification-bell.tsx`, its rows are `NotificationLink`, links instead of menu items; code of yours that calls
  `listNotifications()` passes `{ limit }` and gets only the list, the count comes from `countNotifications()`.
- **Sample data when the app starts:** `pnpm dev --seed` (or `pnpm dev:seed`) adds the demo accounts and volume
  data before starting, and `DEV_SEED=full` in `.env` does it on any start that finds a database without them,
  so what you changed by hand stays. `--seed=minimal` and `DEV_SEED=minimal` add only the accounts.
- **Projects can be edited:** a project's page has an Edit button for its creator and the organization's
  admins, in the form that creates one (`ProjectForm`, until now `CreateProjectForm`), so the example new
  features copy now covers create, edit and delete. It records a new event, `project.updated`. See the
  upgrade note.
- **A notification can open the record it's about:** a type's `href` in `src/lib/notifications/types.ts` can be
  a function of the notification's `data`, such as `/projects/<id>`, for the bell and the email alike
  ([docs/notifications.md](docs/notifications.md)). Upgrade note: nothing to do for your own types; code of
  yours that reads a type's `href` should call `notificationHref(type, data)`.
- **Badges for a status:** `Badge` has `success`, `warning` and `info` variants, readable in light and dark mode
  (`theme.test.ts` checks them), so a feature's "Paid" or "Overdue" needs no colors of its own.
  Settings > Billing shows an active subscription in green and a trial in blue. If you wrote
  `bg-success/12 text-success` on a badge, use the variant: that text was too pale in light mode.
- **Analytics can leave out page views:** with `ANALYTICS_PAGE_VIEWS=false`, browsers report no visits, and the
  events your server records (sign-ups, new organizations, plan changes) are still sent
  (`docs/analytics.md`, "Without page views"). It's on by default, so nothing changes when you update; build
  again after changing it.
- **Sizes go up to terabytes:** a plan with 1,024 GB of storage says "1 TB" (`src/lib/size.ts`). Nothing to
  do when you update.
- **People can tell a test payment from a real one before they pay:** Settings > Billing and the
  page that confirms a plan change say in amber when no real money is charged (Stripe test keys, the
  local provider), with a test card to use, and in a quiet line when payments are real
  (`PaymentMode` in `src/features/billing/components/payment-mode.tsx`). Upgrade note: a payment
  provider you added yourself needs the new `testMode` in `BillingProvider`; return `false` unless
  you know its account is a test one.

- **A one-time purchase keeps what was charged for it:** `billing_purchase` now has the amount, after
  discounts and before tax, and its currency, so changing a price later doesn't change what past
  purchases cost. An organization's data export has both. See the upgrade note.

### Changed

- **Quieter save feedback:** toasts ("Saved", "Organization renamed") appear at the bottom right, or along the
  bottom on phones, instead of the top center, where they covered the header, banners and menus. The
  organization and profile name forms keep Save off until the name changes, and turn it off again once
  saved (`useSavedValue()` in `src/hooks/use-saved-value.ts`). Upgrade note: a test of yours that saves
  one of these names unchanged finds the button disabled.
- **A long dialog keeps its title and close button in view** while its content scrolls. Upgrade note: the
  padding and grid moved from `DialogContent` to an inner element, so a `p-*`, `gap-*`, `max-h-*` or `overflow-*` class of
  yours on `DialogContent` no longer reaches the content; put it on an element inside.
- **`pnpm db:seed` refuses a database on another computer:** its accounts have a published password, and an app on
  localhost can still be using a shared database. Upgrade note: if your development database is hosted
  elsewhere, run `pnpm db:seed --remote-database`; `pnpm dev:setup` skips the sample data there and says so.
- **On an upright tablet the sidebar is a drawer, as on a phone:** below 1,024 pixels it opens over the page
  from the button in the top bar, so a page on an iPad has the whole width instead of two thirds of it.
  Landscape tablets and computers keep the sidebar in view. Upgrade note: if you changed
  `src/components/ui/sidebar.tsx`, its `md:` classes are now `lg:` and it uses `useIsCompact()`
  (`src/hooks/use-mobile.ts`); `useIsMobile()` still means phones.
- **The invite form has one field per row:** a hint or an error under the email no longer pushes the role
  out of line, and long addresses and role names have room.
- **Password managers stay off fields about someone else:** their "Unlock your vault" menu covered the invite
  form's email. A `TextField` with `autoComplete="off"`, and `SearchForm`, now carry the attributes their
  extensions respect (`src/lib/password-managers.ts`). Nothing to do when you update.
- **The primary button is easier to read:** white on the `datapulse` green and the `salespro` orange had a
  contrast of 3.2:1 and 3.6:1, below the 4.5:1 that text needs (WCAG AA). Both colors are darker now, in
  the app and in emails, and hovering darkens the button in every palette instead of making it paler.
  `theme.test.ts` asks for 4.5:1, hover included. See the upgrade note.
- **Red text is easier to read:** Delete buttons, red badges, errors and the deletion banner had a contrast as
  low as 3.1:1. `--destructive` is darker in light mode and lighter in dark mode, on a fainter tint.
  `theme.test.ts` asks for 4.5:1 here too, hover included. See the upgrade note.
- **A project's page puts Edit and Delete beside its name,** with the header the other pages use.
- **`pnpm dev:doctor` is easier to read:** passed checks are green, warnings yellow and problems red at a
  terminal, and the last line counts the warnings. With warnings it no longer says "Everything looks good",
  or with `--production` that the file is ready, as it did with Stripe in test mode. Warnings still don't
  make the command fail. Nothing to do when you update.
- **The database stays quick with many rows:** a page of projects is read in order from an index
  instead of sorting all of the organization's projects, and deleting an account or an organization
  no longer reads whole tables to find its rows. A test
  (`src/lib/db/__tests__/foreign-key-indexes.test.ts`) asks for an index on each new foreign key, or
  the reason it needs none. See the upgrade note.
- **Actions in one organization wait for each other less:** while one of its members was
  acting at a plan limit, every other write that points at that organization waited,
  such as a notification. With `lockOrganization()` they no longer do, and still only one such action
  gets through at a time.
- **CI skips the end-to-end suites on a push to `main` that changes only documentation**
  (`.github/workflows/ci.yml`), once the push before it passed; `pnpm check` still runs, and pull
  requests always run every suite. Nothing to do when you update.

### Removed

- **The table `trial_reminder`**, which nothing here used. See the upgrade note.

### Fixed

- **A browser left signed in no longer gives away an account without a password:** a first password could be
  added up to 24 hours after signing in, and signing in with it made a new session, so whoever sat down at the
  browser kept the account. Now it takes a sign-in from the last 15 minutes; after that, the account page says to
  sign in again in place of the form. The owner gets an email when a password is added, with a link to replace it;
  resetting it from a browser still signed in now says the password was updated, not that the session ended.
  Upgrade note: `FRESH_SIGN_IN_MS` in `src/lib/auth/session.ts` is gone; `signedInRecently()` answers instead.
- **A tab left on another organization no longer acts on the one you switched to:** all tabs share the active
  organization, so after switching in one tab, a tab still showing the old one could delete, invite to, rename, buy
  for, export or add projects to the new one. Now it's refused, with a message saying which organization is active ([docs/organizations.md](docs/organizations.md),
  "Several tabs"). Upgrade note: a form of yours that posts to `startCheckout` or `createProject` needs
  `<ShownOrganizationField />`, or it's refused; `scheduleOrganizationDeletion()`, `cancelOrganizationDeletion()` and
  `openBillingPortal()` take the shown organization's ID (`useShownOrganization()`). Your own Server Actions on the active organization need the same
  check: `src/__tests__/server-actions.test.ts` lists the ones without it.
- **Settings > Billing says what goes on under a plan given by hand:** when a subscription's free trial ends and its
  first payment is taken, and how many members a per-member one is billed for.
- **Switching only the billing interval is worded as that:** "Switch Pro to yearly billing" instead of "Switch to Pro",
  with what the payment covers (a year from today, less the unused part of the month). The message after a change
  names the interval, and under a plan given by hand it speaks of the subscription.
- **Plans sold by your sales team:** one without a price keeps its "Your subscription" badge under a higher given plan,
  and one with a price no longer changes the "months free" beside "Yearly".
- **No second subscription after `BILLING_PROVIDER` is switched:** an organization still paying through the previous
  provider could check out at the new one and pay for both. Settings > Billing now tells it to contact you, and
  checkout refuses it. The local test provider holds nothing back. Upgrade note: if you have switched between two real providers, mark each
  subscription canceled here once it has ended there, or that organization can't subscribe
  ([docs/billing.md](docs/billing.md), "Switching providers").
- **A canceled subscription is resumed before its plan or interval changes:** with time left, it could still be
  switched, and Stripe could charge a full year for a subscription that ends anyway. The confirmation page now shows
  the end date with "Manage billing" and "Email support" instead of a price. Upgrade note: `decideChange()` takes the
  subscription's `cancelAt` and can answer `{ refused: "canceling" }`.
- **A link to a section of another page opens at that section, every time:** "Notification settings" went to the
  section on the first visit and to the top of the page on later ones, and such an address opened directly stayed at
  the top. `ScrollToHash` in the root layout now takes both to the section once the page shows it. Upgrade note:
  `NAVIGATION_START`'s `detail` is now `{ url, type }` instead of the address.
- **A plan given by hand is offered to keep, not to try:** in Settings > Billing its card had a "Try ... free" button and a
  price, as if it were being charged, while the highlighted button sold the smaller plan. The card now says nothing is
  charged for it, its button is the primary one ("Subscribe to keep Business"), and a plan's free days are called
  "First 14 days free". What checkout charges is unchanged.
- **A subscriber who is given a higher plan keeps their billing choices:** Settings > Billing forgot whether they pay
  monthly or yearly and hid the button to switch, and didn't say when a canceled subscription underneath ends. For a
  given plan that only your sales team sells, it now says to contact sales instead of "subscribe to it below".
- **A plan your sales team sells shows only "Contact sales", also with a price** in `src/config/plans.ts`: a second button
  led to a checkout that refuses the plan.
- **The logo keeps its shape in every corner style:** with `radius: "soft"` it became a circle, unlike the icons. Its
  corners now follow the style in proportion to its size (`--radius-mark` in `palettes.css`), and `"soft"` is `1.25rem`
  instead of `1rem`, so it can be told from `"modern"`. Upgrade note: with your own corner style, add a `--radius-mark`
  to its block, and take `rounded-*` off any `BrandMark` of yours.
- **A sign-in that fails away from the form is explained:** a sign-in link that expired or was used already, or an
  expired confirmation link, led to an empty sign-in form without a word, and a sign-in canceled at Google or GitHub
  to the home page. They now end on `/sign-in`, which says what happened and still leads to the page the person wanted.
- **Error messages say what to do next**, and in the person's language: a Better Auth error without a translation
  showed its technical English text; now the form's own message shows. Upgrade note: an `APIError` of yours with a
  `code` needs a text for it under `authErrors`; one without a code still shows its `message`.
- **Scripts explain what's wrong instead of printing a stack trace:** `pnpm db:seed` and `pnpm db:migrate:deploy` when
  the database can't be reached or its address isn't valid (that trace held the database password), and the list of invalid environment variables starts each line with the variable.
- **A collapsed sidebar stays collapsed:** the choice is kept across reloads, and the page shows it from the
  first paint instead of opening the sidebar and closing it again.
- **Deleting an account takes its password (security):** left blank, or not sent, a sign-in within a day was
  enough, so whoever found a browser left signed in could delete the account. `/delete-user` now refuses that
  (`INVALID_PASSWORD`), and the form says "Enter your password". An account without a password still needs a
  sign-in within a day. If code of yours calls `authClient.deleteUser()`, send the password.
- **A sign-in link can't lead to another site (security):** with `/a/..//example.com` as its `callbackUrl`,
  `/sign-in` sent someone already signed in to example.com, which a fake sign-in page could use.
  `safeCallbackUrl()` in `src/lib/auth/callback-url.ts` now refuses it. 1.1.0 and 1.2.0 are affected: take this
  fix even if you don't update yet.
- **Analytics counts visits to public pages in Docker too:** an image was built without knowing that analytics
  was on, so the home page, pricing and the other public pages never reported a visit. **If you run analytics
  in Docker, those visits are counted from your next build on:** check whether you need visitors' consent
  first, or set `ANALYTICS_PAGE_VIEWS=false` (`docs/analytics.md`). Both Compose files need nothing else; if you
  build images by hand or in CI, pass `ANALYTICS_PROVIDER`, and `ANALYTICS_PAGE_VIEWS=false` if you set it, as
  build arguments.
- **A notification email's link opens the right organization:** someone in several organizations got the page of the one
  they were working in, or "not found" for a record. The link now names its organization, and asks before
  switching to it. See the upgrade note.
- **The bell loads again each time it's opened.** After a failed load it kept saying "Couldn't load notifications" until
  the next minute or page.
- **A project's name that is one long word wraps** instead of making the project list scroll sideways on a phone, and one in
  its description is no longer cut off.
- **The dashboard no longer loads every project** to show the last five and a count.
- **The guides match the code again:** page widths, button sizes and card edges in `docs/design.md`, and
  `app.json` as the file for your own notifications' and emails' texts.
- **The analytics guide no longer says you need no consent banner:** without cookies, page views can still
  need visitors' consent, in the EU in particular (`docs/analytics.md`). If you turned analytics on
  relying on that, check the rules where you and your visitors are. The code hasn't changed.
- **A dialog with a form stays open while it's being sent:** closing New project, Edit project or Invite before
  the answer came hid the error, or saved what looked canceled. Your own dialogs do the same when their form uses
  `SubmitButton`. Nothing to do when you update.
- **A confirmation dialog stays open until its answer is in:** Escape or Cancel closed `ConfirmAction` while
  the action was still running, and an error that came back showed the next time it was opened.
- **On a phone, Settings > Members shows each person's role:** the picker was squeezed to an empty box. It now
  sits above Remove, and long names and addresses wrap.
- **The usage analytics choice names your product** instead of showing `{product}`.
- **"Start over" at sign-up works with the bot check on:** the form came back without its check, so the next
  try waited 15 seconds and was refused until a reload.
- **An invitation names an organization's own role**, in the email and on its page, when a feature of yours
  adds roles (`organizationRoleSources`). It said "a member". Nothing to do when you update.
- **Changing your password no longer moves you to another organization:** Better Auth replaces the
  session, and the new one started in the organization joined last; it now stays in the one you were
  working in. The same goes for any plugin that replaces the session. Nothing to do when you update.
- **A dropped connection no longer locks a confirmation dialog:** its button kept spinning until a
  reload. `ConfirmAction` now shows what went wrong and can be tried again; "Mark all as read" in the
  notification bell says so too, and a notification opens even when it can't be marked as read.
- **Switching organization says why it failed** instead of only closing the menu.
- **Billing confirms a purchase or plan change while a higher plan given by hand is in use.** It waited
  a minute for the plan to change, then told the customer to contact support.
- **Scheduling an organization's deletion twice** (another owner, a second tab) no longer announces a
  later date than the real one.
- **Leaving an organization** goes straight to the page that opens or creates another, instead of
  through the dashboard.
- **Deleting an account keeps the invitations it sent:** they disappeared without notice and their
  links stopped working. An owner of the organization now takes them over, except those the person
  could no longer have sent. An invitation from someone made a plain member since is now refused
  whatever role it offers; before, one for a member still worked. Nothing to do when you update.
- **Two billing events at the same moment can't leave an old plan active:** the one that asked the
  provider first could be stored last, such as an active subscription over its cancellation.
  `applyBillingEvent()` now reads the subscription again if the account changed meanwhile. A
  subscription event asks the provider once more than before.
- **A plan change just after a free trial ended is billed:** until the webhook arrived, the change was
  made as if the trial were still running, without charging for it. The confirmation page and the
  change itself now go by the subscription's state at the provider, and confirming a price that's no
  longer right shows the new one first.
- **One organization that can't be deleted no longer holds up the others:** when a feature's cleanup
  failed for one whose 30 days were over, none of that day's were deleted. The daily job now deletes
  them one at a time and reports the failure at the end, and the public demo's expired sandboxes the
  same way. Upgrade note: a cleanup of yours in `organizationCleanups` or `sandboxCleanups` is now
  called once for each organization or sandbox, still with a list.
- **An organization whose deletion was just called off is never deleted:** the daily job read its list
  once, so an owner who canceled, or subscribed again, while it was busy with another organization lost
  theirs all the same. It now looks again just before each one, under the organization's lock. Upgrade
  note: a cleanup of yours in `organizationCleanups` gets the deletion's transaction as `db`; use that one
  rather than a connection of its own, and wrap a query whose error you catch in `db.transaction()`.
- **`?q=%00` in an address no longer fails a page that searches:** `firstParam()` and
  `parseSearchParams()` drop NUL characters, which PostgreSQL refuses. Nothing to do for any of these
  when you update.

### Upgrade notes

- **What a purchase cost:** run `pnpm db:migrate`. Purchases you already have keep an empty amount: the
  provider's dashboard has it. A payment provider you added needs `paid` in its `purchase.completed`
  and `purchase.refunded` events (`paidAmount()` in `src/lib/billing/purchase-price.ts`, or `null`), and
  a `BillingStore` you wrote gets it to store. The database now refuses a purchase without units or with
  a negative amount.
- **If code of yours uses `trial_reminder`:** keep its definition from the previous version in a schema
  file of your own, or the migration deletes the table and its rows.
- **Billing code of your own:** a `BillingStore` you wrote (a test's, say) needs the new
  `accountVersion()`. A form of yours that confirms a plan change through `startCheckout` sends how it's
  billed (`decideChange()`) as `confirmed`, as the confirmation page does, instead of `yes`.
- **New indexes:** run `pnpm db:migrate`; it adds three and replaces one. Building them holds up writes to
  `project` and `notification` for a moment; with millions of rows, migrate at a quiet time. If the new
  foreign key test names a table of your own, add the index it asks for.
- **A palette of your own with a call to action below 4.5:1** now fails `theme.test.ts`: darken `--cta` in
  `palettes.css` and its hex in `theme.ts`. To keep the old green or orange, lower the test's limit.
- **A red of your own:** if you changed `--destructive` in `globals.css`, `theme.test.ts` now asks for
  4.5:1 as text on its own 15% tint. Darken the light one or lighten the dark one, or lower the test's limit.
- **Tints behind red text** are `bg-destructive/10`, and `/15` while hovered, in both modes. Change `/20` and `/30`,
  `dark:` ones included, in your own components and in a `button.tsx`, `badge.tsx` or `dropdown-menu.tsx` you
  customized; the test fails on a stronger tint in those.
- **Links in notification emails** are now `/organizations/<id>/open?to=<page>`: adjust a test of yours that
  expects the page itself. If you send emails about an organization another way, build their links with
  `organizationHref()` (`src/lib/auth/callback-url.ts`). Emails already sent work as before.
- **`project.updated` is a new event:** a listener of yours with a case or a text for every event type needs
  one for it. If your code imports `CreateProjectForm`, it's now `ProjectForm` in `project-form.tsx`, with
  `onSaved` for `onCreated`.
- **A Better Auth plugin or endpoint of your own:** `src/lib/auth/__tests__/endpoints.test.ts` is new and
  fails until each endpoint a browser can call is closed (`disabledPaths`) or listed in `endpoints.ts`
  beside it with what decides who may call it ([docs/auth.md](docs/auth.md)). Nothing to do otherwise.

## 1.2.0 (2026-12-23)

### Added

- **A click on a link shows that it worked:** on a slow connection nothing changed until the next
  page arrived. A thin bar now runs along the top once that takes longer than a moment
  (`NavigationProgress` in the root layout), for links, `router.push()` and back or forward, with no
  new package: Next.js reports the start of each navigation to `src/instrumentation-client.ts`.
  Nothing to do when you update.
- **What to check when a deployed app misbehaves:** `docs/deployment.md`, "When something doesn't
  work", goes from what you see (a plan that doesn't change after paying, missing emails, refused
  sign-ins, jobs that don't run) to where to look.
- **Less to write for a form or a sidebar link:** `useFormSubmit()`
  (`src/hooks/use-form-submit.ts`) holds the steps most forms sent from the browser repeated
  (check the fields, send, show the failure, free the button); `SubmitButton` takes `pending` for
  such a form, so its spinner isn't written by hand; `SidebarLink`
  (`src/components/sidebar-link.tsx`) is one link in the sidebar. The kit's sidebar and its
  account and organization forms use them (`docs/design.md`, "Components"). Nothing to do when you
  update: forms and links written the old way keep working.

- **One choice of a few, side by side:** `SegmentedControl`
  (`src/components/segmented-control.tsx`), which the plan cards' monthly and yearly switch uses.
  Nothing to do when you update.
- **A coding agent can review its own work:** the `review-change` skill
  (`.agents/skills/review-change/SKILL.md`) checks a change against this codebase's rules, such as
  tenant boundaries, permissions, translated text and migrations, then runs the checks and reports
  their output. Type `/review-change` in Claude Code, or ask another agent to follow the skill.
  Nothing to do when you update.

### Changed

- **Better Auth 1.7.30 (was 1.7.14):** sixteen releases of fixes. It clears the high-severity advisory
  GHSA-q747-mqgr-4gh7 from `pnpm audit`; that one is about signing in with a phone number, which
  the kit doesn't use. The auth tables stay the same, so there is no migration for it.
- **Every app page's title looks the same:** the dashboard and Settings use `PageHeader` like
  Projects, so their titles are semibold instead of bold, as `docs/design.md` says. The demo's
  empty inbox uses `EmptyState`.
- **"2 months free" follows your prices:** the pricing cards, Settings > Billing and the landing
  page work the saving out from `src/config/plans.ts` (`yearlyFreeMonths()`) and leave it out
  unless every plan saves the same whole number of months. It was typed into the messages, so a
  price change made it a false offer.
- **The app's Docker image runs as `node` (user ID 1000)**, like the worker's, instead of a user of
  its own. See the upgrade note.
- **Setup installs pnpm with `npm install -g pnpm@12`:** Node.js 25 and later don't include Corepack,
  so `corepack enable`, the first command in the README, failed on Node.js 26.

- **Better Auth's endpoints the app doesn't use are closed:** they answer 404 over HTTP
  (`disabledPaths` in `src/lib/auth/server.ts`). Among them was one that emailed any unconfirmed
  address with no bot check, and one that gave the browser its session tokens. See the upgrade note.
- **An auth module can keep a session out of an organization:** `mayOpenOrganization`
  (`src/lib/auth/extension.ts`), asked by `getSession()`, so it holds on every page, action and
  route. Nothing to do when you update.

### Fixed

- **An upgrade works when the bank asks for a confirmation (Stripe):** with a card that needs 3-D
  Secure, changing plans said the payment didn't go through and gave no way to confirm it. The
  person now goes to the invoice's page at Stripe to confirm, or to pay with another card after a
  decline, and the plan changes once it's paid. See `docs/billing.md`, "Changing plans".
- **A plan change the provider can't price says so:** during an outage, or with a price archived in
  its dashboard, the confirmation page showed the general error page. It now says nothing changed,
  with a link back.
- **Organizations with more than 100 members open for all of them:** `requireOrg()` looked the
  person up in a member list Better Auth cuts at 100, so some members, owners included, were sent
  to "create an organization". It reads their own membership now, and Settings > Members lists
  everyone, in the order they joined.
- **Nobody is a member of one organization twice:** the database refuses it, and accepting an
  invitation to an organization you're already in says so. Two requests at once could add someone
  twice, which counted (and could bill) them twice.
- **Replacing a price no longer breaks its subscribers:** after `pnpm billing:setup --replace`, or a
  new price in the environment, every event about someone on the old price failed with
  `unknown price`, so their cancellations were never stored. The plan is now also read from the
  price's product.
- **Two tabs, one subscription (Stripe):** two checkouts opened before either was paid could both be
  paid, and the organization was charged twice. See `docs/billing.md`, "How it works".
- **An older subscription doesn't replace a newer one:** with two active, any event about the older
  one stored it, and the organization dropped to Free when it ended while the newer one was still
  being paid.
- **Phones show what was cut off:** the public header shortened the product's own name at 375px (it
  now leaves out the theme button on phones, which follow the system's theme), and a long file path
  in a blog post made the page scroll sideways.
- **What a feature adds to the plan's card has more room:** on Settings > Billing, `billingUsage`
  components get one column on phones and share one row on a wide screen, so a button in one fits.
- **Code in a blog or changelog sentence** no longer shows its backticks.
- **The line beside the sidebar button** sits in the middle of the top bar, not at its top edge.
- **The arrow keys switch between monthly and yearly prices:** the switch was announced as radio
  buttons but only answered to clicks, Space and Enter.
- **No made-up project bar on an unlimited plan:** the sidebar's project count drew a bar 28% full
  when the plan has no limit. It shows only the count now.
- **A new Linux server's first account can be confirmed:** Docker created `.outbox/` as root, so the
  app couldn't write emails there and logged no link either. `docs/deployment.md` now creates the
  folder for the app's user, and the links are logged even when the file can't be written.
- **The setup docs name what they missed:** the Stripe events a hand-made webhook needs (`.env.example`
  left out refunds, lost disputes and delayed payments: compare your endpoint with
  `docs/billing.md`, "By hand"), where to replace the kit's logo
  (`src/components/brand-mark.tsx`), and the switch that publishes your terms and privacy pages
  (`PLACEHOLDER_LEGAL_PAGES`, not the `placeholder` prop, which left them hidden from search).
- **Settings > Billing offers each plan's own trial:** it showed every plan's or none, depending on
  Pro's.
- **Payment setup mistakes are named in the server's log:** a webhook refused for its signature was
  answered with 400 and nothing else, so a wrong `STRIPE_WEBHOOK_SECRET` went unnoticed while
  renewals and cancellations were lost (a first purchase still worked, read back from checkout). It
  now logs `webhook refused` with the reason. The `unknown price` error names the price and the
  variable to add it to, and a checkout that can't be read back is logged.
- **A second copy on one computer doesn't share the first one's database:** every copy starts with
  the same `DATABASE_URL`, so the second one's `pnpm dev:setup` migrated and seeded the first
  one's. Setting up a new copy now stops when that database already has tables, and names
  the four values to change in `.env`.
- **The end-to-end tests never run against `pnpm dev`:** with one on their port they tested it, and
  filled its database with test accounts. They now stop and say the port is taken: stop
  `pnpm dev`, or set `PORT`. To test a server you started for it, set `E2E_REUSE_SERVER=1`.
- **Changing the product's name or a price doesn't break the end-to-end tests:** they read both from
  `src/config/`, and the README and the `add-plan-or-limit` skill name the specs to run after such
  a change.
- **The FAQ on the pricing page says who does what:** owners and billing managers manage billing (it
  said admins, who can only look), viewers don't count as members, and billing managers are told
  about a failed payment too. If you rewrote these answers, check yours.
- **The docs no longer contradict the code:** Stripe's customer portal never switches plans (a step
  for a new plan said to allow it), a Vercel deploy applies the migrations itself, and a failed
  background job is found by searching the logs for `job failed` (production logs are JSON, so
  `[jobs]` is never in them).
- **The local Stripe webhook command works again:** the Stripe CLI has needed `--all-snapshot` for
  `stripe listen` since its version 1.51; `docs/billing.md` and `.env.example` have the new command.
  The docs also say to run `stripe login` first, use your app's own port and restart after setting the secret.
  Nothing to do when you update.

### Upgrade notes

- **Database:** run `pnpm db:migrate`. It first removes duplicate memberships, keeping the one that
  makes the person an owner, else the oldest, then adds the unique index. To see them beforehand:
  `select organization_id, user_id, count(*) from member group by 1, 2 having count(*) > 1;` With
  migrations of your own, regenerate (`pnpm db:generate`) and copy the `DELETE` from
  `drizzle/0008_one_membership_per_person.sql` above the new index.
- **Stripe:** run `pnpm billing:setup` once with the keys of each account you use (`--live` for live
  ones). It writes each plan's ID on its product, and creates nothing you already have. If you
  replaced a price before, resend its failed webhooks from Stripe afterwards. A restricted key now
  also needs write access to customers and read access to products.
- **If you added Better Auth plugins of your own**, set them to the same version
  (`pnpm add @better-auth/<plugin>@1.7.30`), and read the "Action required" notes of
  [its releases](https://github.com/better-auth/better-auth/releases) from 1.7.15 to 1.7.30.
- **If your `sendVerificationEmail` throws to refuse a sign-up**, refuse it in a
  `databaseHooks.user.create.before` hook instead: Better Auth now logs that error and signs the
  person up.
- **If your code reads `organization.members` or `organization.invitations` from `requireOrg()`**, use
  `listMembers()` and `listOpenInvitations()` in `src/features/organizations/queries.ts`:
  `requireOrg()` returns only the organization and the person's own membership.
- **If your browser code calls a Better Auth endpoint the kit doesn't** (`authClient.listSessions()`,
  `linkSocial()`, `organization.getFullOrganization()`, ...), take its line out of `disabledPaths` in
  `src/lib/auth/server.ts`, or call it from the server through `auth.api`.
- **If you wrote a billing store or provider:** `saveSubscription` returns whether it stored the
  subscription. A provider's `createCustomer` and a snapshot's `createdAt` are optional, and so is
  the `paymentUrl` its `planChange.apply` can return.
- **On a Linux server with Docker Compose and `EMAIL_TRANSPORT=outbox`**, give the folder the app
  writes to its new user, or emails can't be saved there. Do it once this version is built and
  before it starts, since the running one may lose access. In the repository's folder on the server:

  ```bash
  docker compose --env-file deploy/.env.production --profile app build
  mkdir -p .outbox && sudo chown -R 1000:1000 .outbox
  docker compose --env-file deploy/.env.production --profile app up -d --wait
  ```

  Emails sent over SMTP or Resend aren't affected.

- **If you changed the text of `plans.yearly` or `marketing.home.pricingBody`** in the messages, keep
  your wording: both now also receive `months`, which your text may leave out.

## 1.1.0 (2026-12-21)

### Added

- **Contact dialog:** the footer's "Contact", pricing's "Contact sales" and the plan change page's
  support button open `ContactDialog` (`src/components/contact-dialog.tsx`): the support
  address, a button that copies it and one that opens the email app. A bare `mailto:` link did
  nothing on a computer with no email app set up, so it looked broken. Upgrade note: the footer's
  Contact is now a button, so a Playwright `getByRole("link", { name: "Contact" })` finds nothing;
  use `getByRole("button", ...)`.
- **Cloudflare Web Analytics:** `CLOUDFLARE_WEB_ANALYTICS=true` lets Cloudflare's beacon through
  the Content Security Policy, for real visitors' load times and Core Web Vitals in Cloudflare's
  dashboard without cookies (`docs/analytics.md`).
- **Alerts are tagged in error reports:** `reportError()` takes `alert` for a report that
  announces a finding rather than a failure (a scheduled check reporting what it found), sent as
  Sentry's `alert` tag, so triage can tell it from a bug to fix (`docs/monitoring.md`).
- **Message keys are type-checked:** `src/i18n/app-config.d.ts` gives next-intl the shape of the
  English messages and the list of languages, so a misspelled key, a missing namespace or a
  sidebar label (`src/config/navigation.ts`) with no text fails `pnpm typecheck` instead of
  showing the raw key on a page (`docs/i18n.md`, "Adding text").
- **Invitations are confirmed, and capped:** Settings > Members shows the address and role back
  before the email goes ("Yes, send it" or "Change"), and an organization sends at most 50
  invitations a day, at most 3 to one address, canceled ones included
  (`INVITATIONS_PER_DAY`, `src/lib/auth/invitation-limits.ts`). Better Auth's `resend` option is
  refused: it mailed a pending invitation again past any limit (`docs/organizations.md`,
  "Invitations").
- **Colored setup output:** `pnpm dev:setup` and `pnpm db:seed` show steps in cyan, what's done in
  green, failures in red and the demo accounts, password and commands highlighted, at a terminal
  only (plain in CI, pipes and with `NO_COLOR`; `scripts/terminal-style.mjs`).
- **A note under "Check your inbox" for sign-in links:** sign-in extensions can add
  `LinkSentNote`, shown after a sign-in link is requested, for every address alike (for example
  how accounts that can't sign in by link get in; `features/auth/sign-in-extensions.ts`).
- **Shared page-header and scroll-table primitives:** `PageHeader`
  (`src/components/page-header.tsx`) standardizes app/setup/admin page titles, back links,
  descriptions and action rows; `TableScrollFrame` (`src/components/table-scroll-frame.tsx`)
  wraps tall tables and lists with bounded desktop scrolling, sticky `<thead>` headers and
  natural mobile scrolling (`docs/design.md`).
- **Your features' text has a file of its own:** your features' messages go in
  `src/i18n/messages/<locale>/app.json`, a message area that ships empty and that kit updates
  never change, instead of `core.json`, where updates add keys too: merging an update that added
  messages conflicted over your features' text in every language (`docs/i18n.md`).
- **Deploying with Coolify:** `docker-compose.coolify.yml` runs the database, its migrations and
  the app on a server managed by [Coolify](https://coolify.io), which ignores the Compose profiles
  `docker-compose.yml` relies on. `docs/deployment.md`, "Coolify", gives the steps.
- **A way into the code and its settings:** `docs/architecture.md` starts with six files to read
  in the order a request meets them; the top of `.env.example` says local development needs
  nothing filled in and names the variables production needs; README's "With an AI coding agent"
  has three prompts to paste (rebrand, first feature, plans).
- **`pnpm dev:setup` ends with what to edit first:** `src/config/site.ts`, `theme.ts` and
  `plans.ts`, the Projects example to copy, and where the full list (README, "Make it yours") and the code
  map (`docs/architecture.md`) are. `scripts/__tests__/agent-instructions.test.mts` fails when
  that message names a file or `pnpm` script that doesn't exist.
- **Show password:** every password field (`TextField` with `type="password"`) has a button that
  shows what was typed (`src/components/password-input.tsx`, message `common.showPassword`), a
  toggle button whose name stays "Show password". Upgrade note: that name contains "Password", so
  a Playwright `getByLabel("Password")` now finds two elements; add `{ exact: true }`.
- **Sales-led plans by product:** `STRIPE_SALES_PRICES` takes a product ID
  (`prod_123=enterprise`) as well as single prices, so each new deal is just a price added to
  that product, with no settings change or restart (`docs/billing.md`, "Plans sold by your sales
  team"). A price's own entry wins over its product's.
- **The demo accepts only made-up addresses:** with `DEMO_MODE`, invitations go only to addresses
  ending in `@example.com` (`src/lib/auth/demo-address.ts`), refused next to the field otherwise;
  nothing was ever sent, but a real address in a public sandbox invites mistakes (`docs/demo.md`).
- **Every table that points at an organization decides what deleting it does:**
  `src/lib/db/organization-deletion.test.ts` fails for a table whose foreign key to
  `organization` doesn't cascade, or that holds an `organizationId` with no foreign key, unless
  it's listed in `src/lib/db/organization-deletion.ts` with why it keeps its rows and what stops
  the deletion from stranding something the organization paid for or still uses
  (`docs/organizations.md`, rule 4). Upgrade note: if the test fails after updating, either give
  the named table `onDelete: "cascade"` or list it there with its reason and guard.
- **Hardened containers:** in `docker-compose.yml` the app and the worker run with a read-only
  filesystem, no Linux capabilities, no privilege escalation and a process cap (`x-hardened`);
  Next.js's cache, revalidated pages and temporary files go to `tmpfs`, and `migrate` drops
  capabilities too (`docs/security.md`, "Container hardening"). Upgrade note: if your project
  writes files inside the container (local uploads, a cache of its own), give that folder a
  volume or `tmpfs` in `docker-compose.yml` before deploying, or it fails with "Read-only file
  system".
- **Volume data for local development:** `pnpm db:seed` (and so `pnpm dev:setup`) now also adds
  "Northwind Labs" with 65 members in every role, 250 projects, 35 invitations and 150
  notifications, an empty organization, and 220 other customer organizations with 300 people
  (`scripts/seed-volume.mjs`), so paging, filters and empty states are tried locally.
  Deterministic and idempotent, in batches (well under a second); local only, behind the same
  localhost check as the demo accounts. `pnpm db:seed --minimal` skips it. A feature adds its own
  volume data with a file in `scripts/seed-volume/` (see the comment at the top of
  `seed-volume.mjs`). Upgrade note: nothing to do; run `pnpm db:seed` once to get the data.
- **Single-file theme configuration and refreshed SaaS UI:** `src/config/theme.ts` picks a
  WCAG-checked color palette (`datapulse` by default, plus `salespro`, `indigo`, `ocean`,
  `emerald` and `graphite` in `src/app/palettes.css`), a corner radius scale (`sharp`, `modern`,
  `soft`) and the landing page hero layout (`centered` with a framed product preview, or `split`).
  Switching `theme.palette` updates light and dark CSS tokens (including separate brand and
  call-to-action colors), `/icon.svg` (`src/app/icon.svg/route.ts`), `/opengraph-image` and
  transactional emails automatically. Cards gain layered elevation (`shadow-card`), the header and
  sidebar show the shared `BrandMark`, the landing page uses a bento feature grid, and the
  dashboard adds setup progress and stat icon chips.
- **Deleting an organization waits 30 days:** "Delete organization" schedules it
  (`organization_deletion`, migration 0007), tells every owner, shows a banner on every page and
  can be canceled by any owner until the daily cleanup job deletes it. Upgrade notes: Better
  Auth's `organization/delete` endpoint is now refused, and the auth extensions'
  `beforeDeleteOrganization` and `afterDeleteOrganization` are gone: a feature that cleaned up
  outside the database there adds an `OrganizationCleanup` to `lib/jobs/organization-cleanup.ts`.
  Tests that deleted an organization click "Delete in 30 days" and find it scheduled.
- **Nightly database backups with Docker Compose:** `--profile backup` adds a `backup` service
  (`scripts/db-backup.sh`) that dumps the database daily into `BACKUP_DIR`, keeping `BACKUP_DAYS`
  days. `docs/deployment.md` has "Backups": managed databases' point-in-time recovery, this
  service, copying dumps off the server and restoring one.
- **Backups that survive losing the server:** the backup profile's `offsite` service copies each
  dump, encrypted with rclone, to an S3-compatible bucket on another provider (Backblaze B2,
  Cloudflare R2) with a key that can't delete, and pings a check (`BACKUP_PING_URL`) hourly, or
  its `/fail` when no dump is under 26 hours old or the copy failed. `restore-test` restores the
  newest copy into a throwaway database and fails unless it has rows; `docs/deployment.md`,
  "Backups", has the setup, a monthly cron line and moving to a new server. Upgrade note: the
  optional settings are `OFFSITE_*`, `BACKUP_PING_URL` and `RESTORE_PING_URL` (`.env.example`);
  without them the `offsite` service only logs that the dumps stay on the server.
- **Toasts for quick results:** "Saved", "Invitation sent", "Password changed" and the like show
  at the top of the screen for 4 seconds, with a close button (`toast.success()` from
  `src/components/ui/sonner.tsx`, which wraps Sonner, MIT). Errors, and messages that must stay
  where they happened, are still `FormMessage`. Upgrade note: tests that read those six results
  from the form read the toast instead (`toastWith()` in `e2e/support/fixtures.ts`).
- **Page numbers for long lists:** `<Pagination>` (`src/components/pagination.tsx`) and
  `src/lib/paging.ts` (`?page=2`, 25 a page, a page past the end shows the last). Projects uses
  them; `listProjects()` takes an optional `{ offset, limit }`.
- **The plan shows as soon as checkout is done:** back from Stripe's checkout, the billing page
  reads that checkout back from Stripe (`readCheckout` on `BillingProvider`, by the
  `checkout_id` Stripe adds to the success URL) and processes its subscription through
  `applyBillingEvent()`, once, if it belongs to the organization. The webhook still brings
  everything else (renewals, cancellations, failed payments). Locally the first payment no longer
  needs `stripe listen`.
- **Dialogs close from their corner, messages show their tone:** every `DialogContent` has a
  labelled close button (`showCloseButton={false}` for one that must be answered).
  `FormMessage` has `error`, `warning`, `success` and `info` tones, tinted with new `--success`,
  `--warning` and `--info` tokens. Plan cards' buttons wrap in a narrow card, and a per-member
  plan shows its total for the organization's members in Settings > Billing.
- **One demo account per role:** `pnpm db:seed` adds `admin@`, `billing@`, `member@` and
  `viewer@example.com` to Demo Organization next to `demo@example.com`, same password, local
  only. `.env.example` keeps only `POSTGRES_PORT` of the database's Compose settings; the others
  are commented out with their defaults (set them on a server).
- **Images built elsewhere:** `APP_IMAGE` and `MIGRATE_IMAGE` let `docker-compose.yml` start
  images built in CI or on another machine (`pull`, then `up --no-build`); unset, Compose builds
  them as before. The app image carries the address it was built for as the label `app.url`.
- **Faster, simpler CI:** each end-to-end suite (with billing, without it, the demo) runs in a job
  of its own, at the same time, instead of three builds one after another. Every job starts with
  `.github/actions/setup` (pnpm, Node.js, dependencies, browser), the database comes from
  `pnpm db:up` as in development, and everything a run depends on is in the `env` block at the
  top of `ci.yml`. Upgrade note: if branch protection requires the old "Build and end-to-end
  tests" check, require the three new ones (`test:e2e`, `test:e2e:no-billing`, `test:e2e:demo`)
  instead.
- **The whole app in Docker Compose:** `docker-compose.yml` runs the database, its migrations,
  the app and an optional jobs worker, on your computer (`pnpm docker:up`, reading `.env`) or on
  a server (`docker compose --env-file deploy/.env.production --profile app up -d --build
--wait`). One settings file per environment decides everything: its Compose project, ports,
  database password and the app's settings. The app waits for the migrations, and its health
  check follows `PORT`. See `docs/deployment.md`, "Docker Compose". Upgrade notes: the database's
  port is now published on `127.0.0.1` only; add `COMPOSE_PROJECT_NAME`, `ENV_FILE` and
  `APP_PORT` to your `.env` from `.env.example` before using `pnpm docker:up`; and
  `.dockerignore` leaves out `.claude`, which made builds send gigabytes to Docker.
- **The database takes a changed password:** Postgres reads `POSTGRES_PASSWORD` only when it
  creates its volume, so a password set or changed in the settings file afterwards made the
  migrations fail with "password authentication failed". The `db` service's health check
  (`scripts/db-healthcheck.sh`) now logs in as the app does and, when that fails, sets the
  role's password to the settings file's; the app and migrations wait for it.
- **Setting a password after signing up by link:** someone whose account came from a magic link
  or a sign-in provider can add a password in Settings > Account (`/account`), within a day of
  signing in, and then sign in with email and password too. Before, the page only said there was
  no password to change. A wrong password on the sign-in form now says how someone without one
  gets in (a link, or "Forgot password?"). See `docs/auth.md`.
- **Several apps on one computer:** `pnpm dev` starts on the port of `NEXT_PUBLIC_APP_URL` and
  stops with what to do when another app holds it, instead of moving to the next free port where
  sign-in failed with "Invalid origin". On localhost the auth cookies are named after the port
  (`better-auth-3000.session_token`), so apps on different ports no longer sign each other out.
  Deployed apps keep Better Auth's cookie names. Upgrade note: local sessions end once; sign in
  again.
- **A place for roles organizations define themselves:** `organizationRoleSources` in
  `src/lib/auth/organization-roles.ts` and an auth extension's `organization` options let a
  feature add custom roles that `hasPermission()`, the members page and notifications know,
  without changing them. Empty in a fresh copy (`docs/organizations.md`, "Permissions").
- **Billing managers and viewers:** two more organization roles. A billing manager buys,
  changes and cancels the plan and does nothing else; a viewer sees what the organization's
  pages show, creates nothing (`records: create`, checked by Projects' action and hidden on its
  page) and **takes no seat**: viewers count toward no member limit and no per-member price, so
  they can be invited past the plan's limit, and making one a member checks the limit first.
  Owners give every role; nobody gives a role, or changes or removes someone, holding rights they
  don't have (`coversRole()`, enforced on Better Auth's endpoints by
  `src/lib/auth/member-rules.ts`), so admins can't make billing managers. See
  `docs/organizations.md`, "Roles".
- **Download my data:** Account > Your data gives a person everything the product holds about
  them as one JSON file: profile, sign-in methods (names only), sessions, memberships,
  notifications and their preferences, and the analytics choice. Never passwords or tokens: each
  section names its fields, and the writer drops any field named like a secret. Streamed, a few
  an hour per person. Features add their sections to `accountExporters` in
  `src/features/extensions.ts`, and every table now has a line in `src/lib/data-export/tables.ts`
  saying which exports include it or why none does, checked by a test. Sessions that belong to
  someone else (a support person signed in as them, say) are left out through
  `ownSessionConditions` in `src/lib/auth/extensions.ts`. See `docs/privacy-and-data.md`.
- **Export organization data:** Settings > Organization gives an organization's owners
  everything it holds as one JSON file: the organization, members (name, email, role, joined),
  pending invitations, the subscription, one-time purchases with refunds, and projects. Owners
  only (404 for anyone else), a few an hour per organization, and the other owners are told with
  a new essential notification, `organizationExported`; also recorded as the
  `organization.exported` event. Never the payment provider's IDs or members' own data. Features
  add their sections to `organizationExporters`; Projects' is `src/features/projects/export.ts`.
- **Taxes with Stripe:** `STRIPE_TAX=true` turns on Stripe Tax at checkout, for plans and one-time
  purchases: tax calculated from the customer's billing address (then required), a field for a
  business tax ID that appears on invoices, and an existing customer's address and name updated
  from what they enter. Off by default; set up Stripe Tax in the Dashboard first.
  `pnpm dev:doctor` says when it's on. See `docs/billing.md`, "Taxes with Stripe".
- **Product analytics:** with `ANALYTICS_PROVIDER=posthog` (and `POSTHOG_KEY`, `POSTHOG_HOST`),
  page views and a few product events (`signed_up`, `organization_created`,
  `invitation_accepted`, `project_created`, `subscription_changed`) go to PostHog, with each
  organization as a group so activation and retention can be read per organization. Off by
  default (`none`); `console` logs what would be sent. Built to need no consent banner: no
  cookies, no third-party script (page views go through the app's own `/api/analytics`), no
  names, email addresses, IP addresses or query strings, signed-out visitors counted by a daily
  anonymous ID, and nothing at all from people who untick "Include my usage" on `/account` or
  whose browser sends Do Not Track or Global Privacy Control. Sent after the response, so it never
  slows or fails a request. New extension points: `everyPage` in `src/features/extensions.ts`, and
  `userCreated` and `organizationCreated` for auth modules. See `docs/analytics.md`.
- **Skills for coding agents:** step-by-step procedures in `.agents/skills/` (with pointers in
  `.claude/skills/`) for the common ways to extend the kit: `new-feature` (from
  copying Projects to the gates passing), `add-plan-or-limit`, `add-language` (and any
  user-visible text), `add-job` and `add-billing-provider`. Each one points into the docs page
  that describes the recipe and ends with the checks that prove it worked. Each was tried by an
  agent on a real task (a notes feature, an Enterprise plan, Japanese, a notice job) and
  corrected where it misled. `scripts/agent-instructions.test.mts` now also fails when a skill
  names a file or `pnpm` script that doesn't exist.
- **Instructions for every coding agent:** the project's rules moved from `CLAUDE.md` to
  `AGENTS.md`, which Codex and other agents read, and `CLAUDE.md` imports it (`@AGENTS.md`) and
  adds only Claude Code's own notes. `AGENTS.md` stays under Codex's 32 KiB limit: the folder map
  moved to `docs/architecture.md`, the dependency criteria to `docs/dependencies.md`, and the user
  journeys table became a list. The visual QA skill moved to `.agents/skills/visual-qa/`, where
  Codex finds skills, with a pointer in `.claude/skills/` for Claude Code and a "Tools" table for
  either agent. `scripts/agent-instructions.test.mts` checks the size, the import and that each
  skill has both entries. `.claude/settings.json` lets Claude Code run the checks and read-only
  git without asking, and refuses edits to `.env` files.
- **Changelog:** `/changelog` in every language tells your customers what changed: entries are
  MDX files in `src/content/changelog/<language>/<date>-<words>.mdx` (a title, an optional tag of
  new, improved or fixed, and `draft`), shown in full on one page, newest first, each with its
  own anchor. It has an RSS feed per language and a sitemap entry, and it's linked from the
  footer and from "What's new" at the bottom of the app's sidebar. The blog and the changelog
  now share their reader in `src/lib/content/` (listing and checking entries, drafts, links in
  the reader's language, RSS). New extension points: `footerLinks` in
  `src/features/extensions.ts` and `sidebarFooterItems` in
  `src/features/shell/sidebar-extensions.ts`. See `docs/changelog.md`.
- **Bot protection:** with `CAPTCHA_PROVIDER=turnstile` (and `TURNSTILE_SITE_KEY`,
  `TURNSTILE_SECRET_KEY`), the sign-up, sign-in, magic link and forgot-password forms carry a
  Cloudflare Turnstile token, which the server checks through Better Auth's captcha plugin before
  the request goes through. The widget shows only when Turnstile wants someone to tick it, in
  the page's language and theme. Off by default; `pnpm dev:doctor --production` recommends it.
  The e2e tests start two more servers, with Cloudflare's test keys, and need to reach
  `challenges.cloudflare.com`. See `docs/auth.md`, "Bot protection".
- **`pnpm billing:setup`:** creates the payment provider's products and prices from `plans.ts`
  (Stripe: a product per plan, a monthly and a yearly price each, found again by lookup key so a
  second run creates nothing), prints the `STRIPE_PRICE_*` variables, and with `--write` adds
  them to `.env` without changing any that has a value. `--webhook <url>` creates the webhook
  endpoint with the events the app handles and prints its signing secret. It says which prices
  differ from `plans.ts`, and `--replace <key>` makes a new one. Live keys only with `--live`,
  after confirming. Features add their own prices through `catalogExtensions`
  (`src/lib/billing/catalog.ts`). See `docs/billing.md`, "Setting up the prices".
- **Security headers:** every response sends `Strict-Transport-Security` (production builds),
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `X-Frame-Options`, and
  every page a Content Security Policy built when the server starts: scripts, connections and
  frames from your own site only, no plugins, no framing, forms posting to your site only, and
  HTTPS everywhere behind HTTPS. Inline scripts stay allowed, so pages stay prerendered. Features
  add the origins they need through `cspSources` (`src/lib/security/csp-sources.ts`), and what
  the policy blocks is reported through error reporting. See `docs/security.md`.
- **Error reporting:** unexpected errors from server requests (pages, route handlers, Server
  Actions, the proxy), background jobs (each failed attempt as a warning, the last as an error)
  and the browser's error pages go to the service `ERROR_REPORTING` names: `console` (the
  default, the server's log only), `sentry` (`SENTRY_DSN`; any service that accepts Sentry's
  protocol, with no SDK added) or `outbox` (files, for tests). Reports carry the user and
  organization IDs, the route or job and the release; never passwords, tokens, headers or
  bodies, and email addresses only with `ERROR_REPORTING_PII=true`. Pages that fail now show a
  translated error page with "Try again" (`app/[locale]/error.tsx`, `app/global-error.tsx`).
  Your own listeners plug in through `errorListeners` (`src/lib/error-listeners.ts`) and
  `browserErrorListeners`. See `docs/monitoring.md`.
- **Structured logs:** server code logs through `createLogger()` (`src/lib/logger.ts`): one JSON
  object per line in production, searchable by field, and readable lines in development.
- **Blog:** `/blog` in every language, with posts as MDX files in `src/content/blog/<language>/`
  (title, description, date, author, an optional share image and `draft`, checked at build
  time). Translations link to each other, drafts show only in `pnpm dev`, and every page is
  prerendered, with an RSS feed per language (`/blog/feed`), sitemap entries and `BlogPosting`
  structured data. The header and footer link to it through the new `marketingLinks` list, and
  features add sitemap entries through `sitemapPages` (`src/features/extensions.ts`). See
  `docs/blog.md`.
- **Public demo:** `DEMO_MODE=true` turns a deployment into a live demo. `/demo` starts a
  private sandbox in one click (an organization with sample members, projects and a
  notification, signed in as its owner, deleted after 24 hours), with a "Things to try" tour, a
  banner with your call to action (`DEMO_CTA`, `DEMO_CTA_URL`) and `/demo/emails`, which shows
  every email template. Each sandbox has an inbox (`/inbox`) that keeps the emails it would
  have sent; an invitation there can be opened as the person invited and accepted. The banner's
  "View as" switches to any member of the sandbox (the admin teammate, accepted invitees) to see
  the app with their role, and back to the owner. Safe on a public server: no email is sent, sign-up and sign-in
  providers are off,
  and sandboxes are limited per visitor. Features add sample data through `demoSeeders`, and
  delete what they keep outside the database through `sandboxCleanups`
  (`src/lib/jobs/sandbox-cleanup.ts`). See `docs/demo.md`. New tables `demo_sandbox` and
  `demo_email`: run `pnpm db:migrate`.
- **Deploy with Vercel:** a button in the README deploys a copy with a Neon database in about
  five minutes, asking only for two secrets and a Resend API key. See `docs/deployment.md`,
  "Deploy in five minutes".
- **Plans outside a subscription:** billing modules can give an organization a higher plan for
  a while (`grantedPlan` in `BillingExtension`), applied by `getEntitlements()`, which now also
  returns the `grant` in effect; Settings > Billing shows it. Nothing changes until a module
  uses it (`docs/billing.md`).
- **Running without billing:** `BILLING_PROVIDER=none` keeps every organization on the Free plan
  and offers no checkout, for a deployment before payments are set up (`docs/billing.md`).
- **On Vercel, `NEXT_PUBLIC_APP_URL` can stay unset:** the project's production address is used
  until it's set. Production builds on Vercel apply the migrations first (`vercel.json`), through
  `DATABASE_URL_UNPOOLED` when it's set; preview builds skip them.

### Changed

- **One-time checkout charges only the price shown:** a price ID pointing at another product's
  price opened that price's checkout, charging a different amount than the page said.
  `createPurchaseCheckout` now reads the price back first and refuses another amount or currency,
  a price with no fixed amount and a recurring one (`checkPurchasePrice()` in
  `src/lib/billing/purchase-price.ts`); see the upgrade note.
- **Faster end-to-end runs in CI:** the Playwright configs ask for 2 workers in CI (GitHub's
  runners have 2 cores for a private repository, where the default ran every test on 1 worker),
  and each e2e job restores Next.js's build cache (`.next/cache`, one per suite), so its
  production build starts warm. A public repository's runners already used 2 workers.
- **The public demo reuses a live sandbox:** a visitor still signed in to one who clicks **Start
  the live demo** again goes back to its dashboard instead of starting another
  (`startDemo()` in `src/features/demo/actions.ts`; `docs/demo.md`, "Limits").
- **Node.js 22.12+, 24 or 26+, and `jsdom` 28:** `engines` in `package.json` is
  `^22.12.0 || ^24.0.0 || >=26.0.0`, what Vitest 5 declares. `jsdom` stays on 28: version 30
  needs Node.js 22.22.2 (its `undici` 8 calls `zlib.createZstdDecompress` on load), so on 22.12
  every unit test failed with "Failed to start forks worker", and raising `engines` to match
  turned away every machine still on an earlier 22.x at `pnpm dev:setup`. The odd lines 23 and
  25 are not accepted. `pnpm dev:setup` and `pnpm dev:doctor` now read the range from `engines`
  (`scripts/node-version.mjs`) instead of a minimum of their own, so the three can't disagree
  again.
- **An env module is listed once:** `ENV_MODULES` in `src/lib/env/schema.ts` now adds each
  module's variables to the schema itself (`moduleShapes()` in `src/lib/env/module.ts`), with
  their types in `Env`, so the second listing as a `...<name>Env.shape` spread is gone and can't
  be forgotten.
- **`AGENTS.md` has room again:** it was 25 bytes under the 32 KiB Codex reads, so a rule of
  yours pushed its end out of reach. Reference lists moved to the docs, each behind a one-line
  pointer: where each way in leads to a new `docs/user-journeys.md`, the extension points to
  `docs/architecture.md` ("Extension points"), and the folder summary and interface values to
  `docs/architecture.md` and `docs/design.md`, which already held them. The rules themselves are unchanged; the file now
  leaves about 4 KiB free.
- **Public pages download less JavaScript:** the root layout and the marketing header and footer
  read their lists from a new `src/features/site-extensions.ts` (`everyPage`, `marketingLinks`,
  `footerLinks`, `sitemapPages` and the `SitemapPage` type) instead of `features/extensions.ts`.
  Importing that file sent the Client Components of every slot it lists to every page, whether
  they rendered or not. zod is gone from public pages too: `MIN_PASSWORD_LENGTH`, which every
  form field's error text reads, moved to `src/features/auth/password-length.ts`, and
  `src/instrumentation-client.ts` turns on zod's `jitless` mode without importing zod. The sign-in
  and sign-up forms load their schemas, and zod with them, when a field gets focus: public pages
  prefetch both forms through their "Sign in" and "Get started" links. `src/lib/auth/providers.ts`
  no longer imports the auth extension lists at the top (`builtInSocialProviders()` takes them
  from `server.ts`): once pages stopped loading `server.ts` first, an auth extension that reaches
  `server.ts` could break `pnpm build` on `/sign-in`.
- **Checking billing after deploying costs nothing:** the "After deploying" list in
  `docs/deployment.md` now checks a paid plan with a 100%-off, single-use promotion code instead
  of paying and refunding, which costs Stripe's processing fee. `docs/jobs.md` says why setup
  doesn't ask you to choose between Redis and PostgreSQL for jobs.
- **What you edit first is in `src/config/`:** the plans (prices, limits, trials, currency) moved
  from `src/lib/billing/plans.ts` to `src/config/plans.ts`, and the sidebar's pages (`NAV`) from
  `src/features/shell/components/app-sidebar.tsx` to `src/config/navigation.ts`, beside
  `site.ts` and `theme.ts`. `docs/updating.md` now counts all of `src/config/` as yours, so
  updates leave your prices and pages alone. `@/lib/billing/plans` still exports everything
  (the plans and their helpers), so imports don't change. README's "Make it yours" starts with a
  table of where each change goes, and a test fails when it names a file that doesn't exist.
  Upgrade note: if you changed your plans, git reports a conflict in `src/lib/billing/plans.ts`
  (it sees the kit's file shrink to the helpers, not a move): copy your `PLANS`, `Limits`,
  `PAID_PLAN_IDS`, `SALES_PLAN_IDS` and `CURRENCY` into `src/config/plans.ts` over the kit's
  sample values, then take the kit's `src/lib/billing/plans.ts`. Move your own `NAV` entries to
  `src/config/navigation.ts` the same way; `pnpm typecheck` names anything left behind.
- **Unit tests in `__tests__/` folders:** every `x.test.ts` moved from beside `x.ts` into a
  `__tests__/` folder in the same place (`lib/billing/__tests__/entitlements.test.ts` tests
  `lib/billing/entitlements.ts`), so a folder lists its own code once, in any editor;
  `.vscode/settings.json`, which only folded tests under their files, is gone.
  `scripts/__tests__/test-layout.test.mts` fails for a unit test outside a `__tests__/` folder
  and for a `vi.mock()` path that names no module (such a mock stops mocking without an error).
  Upgrade note: git carries your edits to the moved tests over; a test of your own next to its
  code fails `pnpm test` until it moves into `__tests__/` with one more `../` in each relative
  import and mock path.
- **Loose `src/lib/` files grouped:** the environment in `env/` (`env.ts` is now
  `env/index.ts`, so `@/lib/env` stays the same; `env-schema.ts` and `env-module.ts` are
  `env/schema.ts` and `env/module.ts`), error reporting in `errors/` (`errors.ts` is
  `errors/index.ts`, so `@/lib/errors` stays the same; `error-listeners.ts` and
  `browser-error-listeners.ts` are `errors/listeners.ts` and `errors/browser-listeners.ts`), and
  reading the address bar in `url/` (`paging.ts`, `search-params.ts`). Upgrade note: git carries
  your edits to the moved files over; your own imports of `@/lib/env-schema`,
  `@/lib/env-module`, `@/lib/error-listeners`, `@/lib/browser-error-listeners`, `@/lib/paging`
  or `@/lib/search-params` fail `pnpm typecheck` until they use the new paths.
- **Auth files grouped:** `src/lib/auth/` keeps what features and pages use (`session.ts`,
  `organization.ts`, `permissions.ts`, `roles.ts`, `client.ts` and the rest in `docs/auth.md`,
  "Using auth from a feature") on top, with the bot check in `captcha/`, the public demo's
  accounts in `demo/` and auth's own machinery in `internal/`. ESLint refuses imports from
  `internal/` outside auth. Upgrade note: git carries your edits to the moved files over; code
  of your own that imported one by its old path fails `pnpm typecheck` until it uses the new one:
  `captcha.ts`, `captcha-widget.ts` and `csp.ts` are now `captcha/captcha.ts`,
  `captcha/widget.ts` and `captcha/csp.ts`; `demo.ts` and `demo-address.ts` are now
  `demo/demo.ts` and `demo/address.ts`; `cookie-prefix.ts`, `member-rules.ts` and
  `organization-events.ts` are in `internal/`.
- **One helper for the organization lock:** a limit check locks the organization's row with
  `lockOrganization(tx, organization.id)` (`src/lib/db/locks.ts`) instead of writing the
  `select ... for update` itself; Projects and the member limit use it, and so does every feature
  copied from Projects. Upgrade note: nothing to do; your own copies of the
  lock keep working.
- **Billing files grouped:** `src/lib/billing/` keeps what features use (`plans.ts`,
  `entitlements.ts`, `server.ts`, `types.ts`) on top, with the Stripe provider in `stripe/` and
  billing's own machinery in `internal/` (`docs/billing.md`, "Using billing from a feature").
  ESLint refuses imports from `internal/` outside billing, its pages, `pnpm billing:setup` and
  the environment check. Upgrade note: git carries your edits to the moved files over; code of
  your own that imported one by its old path fails `pnpm typecheck` until it uses the new one:
  `stripe.ts`, `stripe-events.ts`, `stripe-setup.ts` and `csp.ts` are now `stripe/stripe.ts`,
  `stripe/events.ts`, `stripe/setup.ts` and `stripe/csp.ts`; `process-event.ts`, `store.ts`,
  `snapshot.ts`, `catalog.ts`, `price-ids.ts`, `plan-change-policy.ts` and `setup.ts` are in
  `internal/`. A feature that imported from `internal/` uses what `server.ts` and
  `entitlements.ts` offer instead.
- **Email sender, currency and editor setup for a rebranded copy:** with `EMAIL_FROM` unset (now
  empty in `.env.example`), emails come from your product's name in `src/config/site.ts`
  instead of "Deftbeam", and `pnpm dev:doctor --production` warns while the sender is still an
  `example.com` address. The currency is one setting, `CURRENCY` in `src/lib/billing/plans.ts`,
  read by the price display, `pnpm billing:setup` and Stripe usage charges (it was "USD" in each).
  `.vscode/settings.json` nests each test file under its source in VS Code's explorer. The
  `visual-qa` skill no longer assumes two copies of the app. Upgrade note: delete the
  `EMAIL_FROM=Deftbeam <noreply@example.com>` line from your `.env` to follow your product's name,
  or set your own sender; nothing else to do.
- **The product is named Deftbeam:** the product name in `src/config/site.ts` (so the interface,
  emails, metadata and share image), the README, `docs/`, the license notice and the examples
  now say Deftbeam, and the repository lives at `github.com/deftbeam/deftbeam`. Names built from
  the product name follow it: Stripe and Paddle lookup keys (`deftbeam_pro_monthly`, ...), the
  data export format (`deftbeam-export`) and file name, the Docker image names in the examples,
  the local database defaults (`deftbeam` / `deftbeam` / `deftbeam`, `COMPOSE_PROJECT_NAME=deftbeam`)
  and the branch and remote names in `docs/updating.md`. Upgrade note: if you kept the kit's
  name in `site.ts`, run `pnpm billing:setup` once so the prices are found under the
  new lookup keys; if your `.env` doesn't set `POSTGRES_USER`, `POSTGRES_PASSWORD` and
  `POSTGRES_DB`, recreate your local database with
  `pnpm db:up` and `pnpm db:seed`. A project that renamed itself in `site.ts` is unaffected.
- **Shared building blocks for lists, and form components out of the auth feature:**
  `SearchForm` (the page's filters given once, as `params`, for both the search and Clear),
  `FilterPills` (`value`, `options`, `href(value)`) and `EmptyState` (`src/components/`),
  `parseSearchParams()` (search params through a Zod schema), `firstParam()` and `buildHref()`
  (`src/lib/search-params.ts`), and `contains()` (`src/lib/db/search.ts`, a search term with `%`
  and `_` matched literally) replace hand-written search forms, filter links, empty states and
  query strings; `docs/design.md` ("Components") says when to use each. `FormState`
  (`src/lib/forms.ts`) is the state type of a form's Server Action, and `SubmitButton` replaces
  the hand-made pending button in `<form action>` forms. `TextField`, `useFieldErrorText()` and
  `FormMessage` moved from `src/features/auth/components/` to `src/components/text-field.tsx`
  and `src/components/form-message.tsx`, since every feature's forms use them. Upgrade note: in
  your own code, replace `@/features/auth/components/text-field` with `@/components/text-field`
  and `@/features/auth/components/form-message` with `@/components/form-message`, and
  `ConfirmPlanChangeButton` (removed) with `SubmitButton`; `pnpm typecheck` names each file that
  still uses an old one.
- **Changing a member's role asks first:** picking a role in Settings > Members (or ticking "Can
  manage billing") opens a confirmation naming the role before and after, since the change takes
  effect at once; cancelling leaves the role as it was, and a refusal (a seat the plan doesn't
  have) shows in the dialog. E2E tests that change roles click "Change role" after picking one.
- **Error reports have levels you can filter and alert on:** a failed billing webhook (a payment
  not yet recorded) is reported as `fatal`, and `ERROR_REPORTING_LEVEL` (default `warning`) sets
  the least serious report sent: `error` keeps retried job attempts in the log only
  (`src/lib/monitoring/levels.ts`). `docs/monitoring.md` shows the Sentry alert rule that
  notifies you of a fatal error at once. Upgrade note: nothing to do; set
  `ERROR_REPORTING_LEVEL=error` in production if warnings are noise.
- **Sample names are the same in every language:** the demo's sandbox people and company ("Alex
  Morgan", "Maya Chen", "Acme Robotics") no longer get Chinese names on Chinese pages; proper
  names aren't translated (`docs/i18n.md`).
- **Sign-in buttons show the provider's mark:** "Continue with Google" carries the four-color
  "G" and "Continue with GitHub" the GitHub mark (`provider-icons.tsx`); a provider without its
  own mark gets a plain sign-in icon. A feature that adds a provider gives its mark through
  `providerIcons` in `features/auth/sign-in-extensions.ts`.
- **Text fields stand out from the page:** `Input`, `Textarea` and `NativeSelect` have the page's
  base background (`bg-background`) instead of none, so a search box on a tinted page area no
  longer blends into it. Dark mode is unchanged.
- **Public pages are fully prerendered, about 10× faster to serve:** the header and every
  `StartLink` no longer read the session cookie, which made the home and pricing pages render
  on every request (about 25–30 a second per app container; over 230 once static). Everyone sees
  "Sign in" and "Get started", and `src/proxy.ts` sends a visitor with a session cookie from
  `/sign-in` and `/sign-up` into the app (to `callbackUrl`, StartLink's new `signedIn`
  parameter, or `/dashboard`). The guards now send an ended session to `/sign-in?session=ended`,
  which the proxy leaves alone. A public demo (`DEMO_MODE`) keeps the old behavior.
- **`requireOrg()` runs once per request:** wrapped in React's `cache()`, so the layout, sidebar
  and each Suspense section share one result instead of each loading the organization's roles.
- **Each public page has its own share preview and canonical address:** `pageMetadata()`
  (`src/lib/seo.ts`) gives home, pricing, blog, posts, changelog, the legal pages and the demo
  page a canonical URL in their language, alternates with `x-default`, and Open Graph and X tags
  made from their own title and description (with `og:url` and `og:locale`). Before, every page
  shared the site's name and description, and a link with a query string counted as a page.
- **Forms and template pages stay out of search results:** sign-in, sign-up and the password
  pages send `noindex`; so do the terms and privacy pages while they're listed in
  `PLACEHOLDER_LEGAL_PAGES` (`src/features/marketing/legal.ts`), which also leaves them out of
  the sitemap. `/sign-up` is no longer in the sitemap.
- **Icons for every client:** `/favicon.ico` (48 px) and `/apple-touch-icon.png` (180 px), drawn
  from the theme like `/icon.svg`. `/en/...` now redirects permanently (308) to the unprefixed
  address.
- **Plan changes made in the app are confirmed first:** a provider whose customer portal can't
  change plans implements `planChange` (`preview` and `apply`, replacing `changePlan`), and
  "Switch to …" opens `/settings/billing/change`, which shows what the provider says the change
  costs now and at the next payment, and changes the plan only when the person confirms. Before,
  one click on the plan card charged the difference. `apply` never bills a free trial. Stripe and
  the local provider change plans in their portal, as before. If you wrote a provider with
  `changePlan`, rename it to `planChange.apply` and add `planChange.preview` (`docs/billing.md`).
- **Unit tests run in Node, about five times faster:** `vitest.config.mts` no longer gives every
  test a browser-like document (jsdom), which took over 90% of their time; none of the kit's tests
  needs one. A test that renders components opts in with `// @vitest-environment jsdom` on its
  first line.
- **Admins no longer manage billing:** they see Settings > Billing and get the payment emails
  (`billing: view`), but buying, changing and canceling the plan is for owners and billing
  managers (`billing: manage`). An owner gives an admin both with "Can manage billing" in
  Settings > Members.
- **Roles are permissions:** what owners, admins and members may do is defined once, as
  permissions, in `src/lib/auth/permissions.ts`, and every check reads a permission instead of a
  role's name: `requirePermission({ billing: ["manage"] })` in actions,
  `hasPermission(member.role, ...)` in pages, `to: { permission }` in notifications. Better
  Auth's organization plugin enforces the same definition, so the rules live in one place and a
  new role is one edit. Nobody can do more or less than before;
  `src/lib/auth/permissions.test.ts` holds the whole table. See `docs/organizations.md`,
  "Permissions".

### Removed

- **`pnpm new:feature`:** the generator that copied Projects under a new name (and, with
  `--replace`, renamed it) is gone. Renaming by text broke on ordinary names (a name inside a
  longer word, names of more than one word), and undoing a run that had created the table left the
  table behind. A feature is now copied by hand, with the `new-feature` skill
  (`.agents/skills/new-feature/SKILL.md`) listing every file to copy and every shared list to add
  a line to, and the test or typecheck that fails when it's missing (for English messages, the
  copied e2e test). New:
  `src/lib/data-export/__tests__/exporters.test.ts` fails for an exporter left out of
  `organizationExporters` or `accountExporters`. Upgrade note below.

### Fixed

- **A dropped connection left forms stuck:** calls through `authClient` threw when the request
  got no answer, so the button of a form such as the profile's stayed disabled with no message.
  They now return the failure like any other error (code `NO_CONNECTION`,
  `src/lib/auth/client.ts`), so `useAuthErrorText()` says the server couldn't be reached, and
  signing out stays on the page and says so when it fails. Upgrade note: `authClient` calls no
  longer throw on a dropped connection, so check `error` in your own code instead of using
  `try`/`catch`; a language you added needs `authErrors.NO_CONNECTION` and
  `shell.signOutFailed`.
- **Signed-in pages failed hydration on phones:** the sidebar swapped its markup for the phone
  drawer while the page was still hydrating, so every phone visit logged React error #418 and
  rebuilt the page in the browser (Lighthouse's mobile run counted it under Best Practices). The
  desktop sidebar now always renders, hidden by CSS on phones, and the drawer is added beside it
  (`src/components/ui/sidebar.tsx`; e2e test in `e2e/shell.spec.ts`).
- **Loading pages look like pages:** `PageSkeleton` is a title, a description and two cards of
  rows instead of one grey block, which read as a page that failed to load.
- **Stripe one-time purchases took no promotion code:** their checkout showed no code field, and a
  purchase a code made free (`payment_status` `no_payment_required`) was ignored, though
  `docs/billing.md` said codes work everywhere. Both now work, so a live check of a purchase costs
  nothing (`docs/billing.md`, "Checking it live without spending money").
- **A longer product name pushed the header's buttons off a phone's screen:** at 375px the
  signed-out header had little room to spare, so renaming `site.name` to a longer word (or a
  browser setting text wider than Geist, as a Linux CI runner does) made the page scroll
  sideways and failed `e2e/blog.spec.ts`. The name is now the one part of the header that
  shrinks, cut off with "…". The phone test also tries a long name, and its failure message says
  what to look for. README, "Testing", has a new section: when a test fails after your change,
  which tests to fix the code for and which to update with it.
- **Deleting every example post failed the build:** `docs/blog.md` and `docs/changelog.md` said
  to delete the example posts and entries when writing your own; with none left, `pnpm build`
  fails on `Can't resolve '@/content/blog/' <dynamic>`. Both pages, and the draft examples
  themselves, now say to keep at least one file (the draft, which production leaves out) or to
  remove the blog or changelog (`docs/pitfalls.md`, "Next.js 16").
- **Your own prices no longer fail the kit's tests:** after editing `src/config/plans.ts` (a
  price, a plan's limit, `CURRENCY`), `pnpm check` failed in five billing tests that expected the
  default values. They now build their own plans, pass the currency, or mock `config/plans`
  (`docs/pitfalls.md`, "Billing").
- **Updating committed a conflict-free merge before its migration step:** `docs/updating.md` said
  `git merge deftbeam`, which commits on its own when nothing conflicts, while the "Database
  migrations" steps run "while the merge is in progress". It now says `git merge --no-commit`.
- **End-to-end tests read every email ever sent:** `.outbox/` keeps all of them, so the first
  look for an email in each test worker parsed the whole folder (26,000 files after two months),
  and an email of an earlier run to the same address could be taken for this one's. The tests
  now read only emails sent since their worker started, skipping the rest by file name without
  opening them (`outboxStamp()` in `src/lib/email/outbox.ts`, `e2e/support/outbox.ts`).
- **Vendor libraries stay in their folders, checked:** `pnpm lint` now refuses `better-auth`,
  `stripe`, `nodemailer`, `resend`, React Email and `pg-boss` outside their own `src/lib/` folder
  (the `VENDORS` list in `eslint.config.mjs`), with a message saying where the import belongs.
  Before, only the rule in `AGENTS.md` said so. Upgrade note: code of yours that imports one of
  them elsewhere now fails lint; move the call into its `src/lib/` folder, or add your file to
  that entry's `owners`.
- **Prices in a currency without decimals showed 100 times too small:** with `CURRENCY = "JPY"`
  (or `KRW`) in `src/config/plans.ts`, a ¥1,900 plan showed as ¥19, because display divided every
  amount by 100. `formatPrice()`, `pnpm billing:setup`'s messages and the provider's price names
  now follow the currency's own decimals (0 for JPY and KRW, 3 for KWD); `majorUnits()` moved
  from `src/features/billing/plan-change.ts` to `src/lib/billing/plans.ts`, beside
  `formatPrice()`, which takes the currency as an optional third argument. Nothing changes in
  `USD` or `EUR`. Upgrade note: code of yours that imported `majorUnits` from
  `@/features/billing/plan-change` imports it from `@/lib/billing/plans`.
- **`pnpm check` failed after renaming the product:** two billing tests expected lookup keys and
  product names built from "Deftbeam", so changing `name` in `src/config/site.ts` failed them.
  They now name their own product (a mock of `site`) and still check that the keys follow it.
  `pnpm auth:generate` also runs Prettier on the schema it writes, so the next `pnpm check`
  doesn't stop on formatting.
- **A plan or interval change waited for the webhook:** after "Confirm" on the plan change page
  the provider had already changed (and billed) the subscription, but Billing showed "Activating
  your plan" until the webhook arrived and, after 60 seconds, "contact support"; a late or lost
  webhook (or no `stripe listen` locally) kept it there on every refresh. The change is now read
  back from the provider (`readSubscription`) and stored before Billing shows, like the return
  from checkout (`src/features/billing/actions.ts`).
- **One demo sandbox could join another (`DEMO_MODE`):** every sandbox invites made-up
  `@example.com` addresses, so two could invite the same one. The inbox filed an invitation by its
  address, so it landed in whichever sandbox already had an account with that address, whose
  visitor could then accept it (or decline it) and see the other sandbox's organization. An email
  is now kept in the sandbox of the account that sent it (`requestedBy`, now also set on
  invitations, with `invitationId`; `src/lib/email/demo.ts`), and only an account of the
  inviter's sandbox can accept or decline an invitation (`beforeAcceptInvitation`,
  `beforeRejectInvitation` in `src/lib/auth/server.ts`, `src/lib/auth/demo/sandbox.ts`). The same
  fix keeps a code for a new address in the sandbox that asked for it.
- **Coming back to sign-up showed "Check your inbox" for the last address** instead of the form:
  Next.js keeps a visited page mounted while hidden, state included. `useResetWhenHidden`
  (`src/features/auth/use-reset-when-hidden.ts`) clears a submitted result when the page is left;
  the sign-in link and forgot-password forms use it too.
- **A plan given to an organization** (`grantedPlan` in `src/lib/billing/extensions.ts`) showed in
  Settings > Billing with the Free card marked "Current plan"; the granted plan's card now says
  "Current plan (granted)", and the plan the subscription pays for, if different, "Your
  subscription".
- **Demo inbox: a link opened from an email in a new tab** (Ctrl-click, middle click) loaded the
  page without running its scripts, unstyled: the tab inherited the email frame's sandbox. The
  frame now lets such tabs leave it (`allow-popups-to-escape-sandbox`).
- **Switching `BILLING_PROVIDER` on a database the previous provider wrote to:** checkout, the
  customer portal and in-app plan changes sent the previous provider's customer and
  subscription IDs to the new one (the local provider in development, then Stripe: "No such
  customer"). They now read the account through `accountAtProvider()`
  (`src/lib/billing/entitlements.ts`): an account the previous provider stored keeps its plan and
  its used trial, its next checkout starts a new subscription, and Manage billing stays hidden
  until then (`docs/billing.md`, "Switching providers"). Also: `idempotentCharges` on
  `BillingProvider` says whether a failed `chargeOnNextInvoice` may be retried (Stripe and the
  local provider: yes). Upgrade note: a provider of your own with `chargeOnNextInvoice` that
  accepts an idempotency key sets `idempotentCharges: true`; code of your own that passes
  `account.customerId` or `account.subscriptionId` to the provider reads them through
  `accountAtProvider()`.
- **A one-time purchase after switching `BILLING_PROVIDER` mixed two providers in one account:**
  the purchase's webhook wrote the new provider and its customer over an account that still held
  the previous provider's subscription, so `accountAtProvider()` took that account for the new
  provider's. A plan checkout then sent the old subscription ID to the new provider's plan change,
  or opened its portal for a customer with no subscription there. A customer from
  `checkout.completed` or `purchase.completed` is now linked only to an account without a
  subscription: an account holding one keeps the customer its subscription was saved with, and
  the new provider's first subscription replaces it whole. This also keeps a payment that completes
  after subscribing (a bank debit) from replacing the subscription's customer. Upgrade note: a
  billing store of your own implements `saveCustomer` the same way (`src/lib/billing/internal/store.ts`).
- **A Stripe price whose product was archived kept checkout broken, and the setup said nothing:**
  archiving a product in Stripe's Dashboard leaves its prices active and holding their lookup
  keys, but checkout refuses them ("its product is not active"). `pnpm billing:setup` found such
  a price and reported it as fine, and `--write` never changed a variable that already had a
  value, so running it again didn't help. It now replaces a found price whose product is archived
  (a new product and price, the lookup key moved), names every price the environment sets that
  checkout refuses (archived, under an archived or deleted product, or not in this Stripe
  account) beside the one to use, and exits with an error; `--write` replaces just those. When
  checkout refuses a price anyway, the error says which price and to run `pnpm billing:setup`.
  Upgrade note: if buying a plan comes back with "nothing was charged", run
  `pnpm billing:setup --write`.
- **An error page with no way out but "Try again":** a page that kept failing left the person on
  a bare page whose one button retried it, and an account, organization or sign-in page lost
  its header (and so the menu that signs out) because its route group had no error boundary of
  its own. Every error page now also links out with a full page load, to the dashboard in the
  signed-in areas and the home page elsewhere (the root layout's failure page too); `(setup)`
  and `(auth)` have their own boundaries; and `src/app/error-boundaries.test.ts` fails when a
  route group with a layout has none. The panel is no longer a second `<main>` inside the
  layouts' own. Upgrade note: a route group you added with its own layout needs an `error.tsx`
  (copy `(setup)/error.tsx`); the `errorPage` messages gain `home` and `dashboard`.
- **Two addresses that threw instead of being refused:** a sign-in link whose `callbackUrl`
  resolves to no valid host (`/%09/%20evil.example`) showed an error page instead of going to
  the dashboard (`safeCallbackUrl()`), and an error report from the browser with a path like
  `// host?token=...` was lost (`scrubPath()`). Both now treat such input as what it is.
  `src/lib/untrusted-input.test.ts` runs the helpers that read the address bar against a few
  thousand generated inputs, and new rule tests fail when a Server Action stops checking the
  session first or a provider's checkout opens without `goToProvider()`
  (`src/server-actions.test.ts`), when a message sends people to Settings for a sidebar page
  (`src/i18n/message-paths.test.ts`), or when billing events delivered twice, out of order or
  after a failure end differently (`process-event.test.ts`). Upgrade note: if
  `server-actions.test.ts` fails for one of your own actions, call the guard first, or list a
  deliberately public action in `PUBLIC_ACTIONS` with the check that takes its place.
- **A checkout the provider refuses comes back to Billing:** when Stripe or Paddle won't open its
  checkout or portal (a price whose product was archived in its dashboard, a key without access),
  the person sees "Checkout couldn't open, and nothing was charged" on Billing instead of an error
  page, and the error is logged and reported (`goToProvider()` in
  `src/features/billing/go-to-provider.ts`, for any feature that sells something). Upgrade note:
  if you see it, check the `STRIPE_PRICE_*` (or `PADDLE_PRICE_*`) values against the provider's
  active prices.
- **Messages point to Billing where it is:** the project limit and the refusal to delete an
  organization with a subscription said "Settings > Billing", but Billing is in the sidebar, not
  under Settings; they now name the Billing page in the sidebar, in both languages.
- **A public demo keeps an email an account asked for:** an email to an address that belongs to no
  sandbox is still dropped, unless the signed-in account whose action sent it is one of a
  sandbox's (`EmailMessage.requestedBy`, `src/lib/email/demo.ts`); then it lands in that
  sandbox's inbox. A module that sends to an address other than the account's own (a code for a
  new email address) sets `requestedBy`.
- **The member limit holds for requests sent at once:** Better Auth writes invitations and members
  outside any transaction of ours, so the checks before those writes couldn't lock, and several
  invitations (or acceptances, or a viewer given a seat-taking role) sent together all passed. Each
  of those writes is now counted again after it, under a lock on the organization row, and a
  request that went over takes its own row back and gets the member-limit message
  (`keepWithinSeatLimit()` in `src/lib/auth/member-rules.ts`; `countSeats()` and
  `countMembers()` take an optional transaction). An invitation canceled this way has already
  been emailed: its link says it's no longer valid.
- **An invitation stands only while its sender could still send it:** accepting one now checks
  that whoever sent it is still a member with a role that covers the one offered
  (`checkInviterStillAllowed()` in `src/lib/auth/member-rules.ts`). Before, an admin who was
  demoted kept their pending invitations, and Better Auth's `accept-invitation` took one even
  after its sender was removed, so they could come back, or bring someone in, with the role they
  gave.
- **Member rules hold for an empty organization ID:** Better Auth treats `organizationId: ""` on
  invite-member, update-member-role and remove-member as the active organization, but the rules
  in `src/lib/auth/member-rules.ts` returned early on it, so an admin could give roles beyond
  their own (billing management, say) or remove a billing manager. The rules now read the
  organization as Better Auth does (`organizationOfRequest()` in `src/lib/auth/roles.ts`).
- **Callback URLs can't leave the site through a tab or newline:** `safeCallbackUrl()` refused
  `//host` and `/\host` but passed `/%09/host`, which URL parsing reads as `//host`, so a
  signed-in visitor opening `/sign-in?callbackUrl=/%09/evil.example` was redirected off-site. It
  now resolves the value and keeps it only when it stays on this origin.
- **A click outside a dialog no longer throws away what was typed in it:** `Dialog`
  (`src/components/ui/dialog.tsx`) now ignores clicks on the backdrop, so New project and Invite
  member close only from their close button, Cancel or Escape. A dialog with nothing to lose can
  pass `disablePointerDismissal={false}`. Upgrade note: nothing to do; your own dialogs get the
  same behavior.
- **Refunds and chargebacks of one-time purchases** were ignored, so a refunded purchase kept
  what it gave. A refund in full (`charge.refunded`) or a lost dispute (`charge.dispute.closed`)
  is now read back from Stripe and marks the purchase in `billing_purchase` (`refundedAt`,
  `refundReason`), once and even when it arrives before the purchase. Partial refunds and open or
  won disputes change nothing; subscription payments are left to their subscription's events. A
  new `purchase.refunded` billing event, also accepted by the local provider. See
  `docs/billing.md`, "One-time purchases".
- `docs/billing.md` said a provider translates its webhooks into four event types; there are
  five, including `ignored` for the ones the app doesn't handle. `docs/i18n.md` now lists
  `app/global-error.tsx` among the steps for a new language.
- Lint, format and type checks no longer scan `.claude/worktrees/`, where Claude Code keeps the
  copies of the repository its agents work in (also in `.gitignore`).
- `pnpm dev` and `pnpm start` no longer print "ExperimentalWarning: CommonJS module ...
  routing.ts is loading ES Module ... next-intl" at startup. The languages moved to
  `src/i18n/locales.ts`, plain values that `next.config.ts` reads without loading next-intl.
  If you added a language, move its code from `routing.ts` to `LOCALES` there.

### Upgrade notes

- **Database:** run `pnpm db:migrate` once for everything below (it also adds
  `organization_deletion`, for organizations waiting to be deleted). With migrations of your own,
  regenerate instead of taking the kit's (`docs/updating.md`).
- **One-time checkout checks its price:** `createPurchaseCheckout` now reads the product's price
  from Stripe first and opens nothing unless it equals `PurchaseProduct.priceCents` in
  `CURRENCY`, paid once, where `priceCents` used to be for display only. If you sell one-time
  products, compare each one's `priceCents` with its Stripe price before deploying, or its
  checkout is refused (the error names the product and the price ID). A restricted Stripe key
  also needs to read prices.
- **Node.js 22.12+, 24 or 26+:** on the odd lines 23 or 25, `pnpm install` now stops with
  `Unsupported engine`: install a current Node.js LTS from nodejs.org and open a new terminal
  (with nvm, also make it the default: `nvm alias default 24`, or `nvm use` on Windows). If you
  updated `jsdom` past 28 yourself, unit tests need Node.js 22.22.2+ and the kit's `engines`
  doesn't say so: go back to `^28.1.0`, or raise `engines` to `^22.22.2 || ^24.15.0 || >=26.0.0`.
  If you merge `package.json` by hand, take the kit's `engines` and `jsdom` lines and keep
  `scripts/node-version.mjs`, which `scripts/setup.mjs` and `scripts/doctor.mts` now import.
- **An env module is listed once:** `src/lib/env/schema.ts` is shared, so merging may conflict
  on `ENV_MODULES`. Take the kit's declaration, with your modules in its list:
  `const ENV_MODULES = [...] as const satisfies readonly EnvModule[]`. Drop the old `: EnvModule[]`
  annotation: with it the list forgets each module's variables, and `pnpm typecheck` says so at
  `moduleShapes()`. Your `...<name>Env.shape` spreads can then go. Two modules declaring the
  same variable now stop the app at startup instead of one silently replacing the other's rules.
- **`AGENTS.md` lists moved to the docs:** `AGENTS.md` holds your rules beside the kit's, so
  merging may conflict in "User journeys", "Where things are", "Extension points", "Interface
  conventions", "Marketing and SEO" and "Pitfalls". Take the shorter version and keep the rules
  you added; move entries you added to the old lists into `docs/user-journeys.md` (a way in),
  `docs/architecture.md` ("Extension points" for a list, "Folder by folder" for a folder) or
  `docs/design.md` ("Components"). From now on `docs/user-journeys.md` and the "Extension
  points" section are shared files (`docs/updating.md`): keep your entries when an update
  changes them.
- **Message keys are type-checked:** after merging, `pnpm typecheck` names each key of yours
  that isn't in the English files, and each one your code builds at run time
  (``t(`status.${value}`)``). Add the missing text, or type the built key where it's made
  (`keyof AppMessages["<namespace>"]`); for a string that only arrives at run time, cast it once
  to the key type, then check it with `t.has()`, as `useFieldErrorText()` does (`docs/i18n.md`,
  "Adding text"). Also:
  - `src/config/navigation.ts` is yours, so the merge leaves your `NAV` untyped and the sidebar
    fails the type check: give it the kit's annotation (`label: keyof AppMessages["shell"]["nav"]`).
  - `Locale` is now `"en" | "zh"` (your languages) in next-intl's APIs: a `string` passed as a
    language (`getPathname`, `<Link locale>`, `getTranslations({ locale })`) is typed `Locale` or
    narrowed with `supportedLocale()`.
  - A message area of yours in `MESSAGE_AREAS` needs its English file in `AppMessages` too
    (`src/i18n/messages.ts`), or its keys fail the type check; so does a helper that takes a
    translator typed `(key: string) => string` (type it from `useTranslations("<namespace>")`).
- **`pnpm new:feature` removed:** nothing to do for the features it made. Delete
  `scripts/new-feature.mts`, `scripts/new-feature-checks.mts`, `scripts/feature-names.mts` and
  their tests in `scripts/__tests__/` if the merge leaves them (it does where you edited them),
  and its line in `package.json`.
- **`site-extensions.ts`:** move your own lines from `everyPage`, `marketingLinks`, `footerLinks`
  and `sitemapPages` in `src/features/extensions.ts` to the same lists in
  `src/features/site-extensions.ts`, and import `SitemapPage` and `MIN_PASSWORD_LENGTH` from their
  new files (`pnpm typecheck` points at each one). Keep that file's imports to what public pages
  show: everything it imports is downloaded on every page.
- **Your features' text, `app.json`:** this version adds an empty `src/i18n/messages/<locale>/app.json`
  to every language and `"app"` to `MESSAGE_AREAS`; if you added a language, give it an
  `app.json` containing `{}` too. Features you generated before stay where they are in
  `core.json` and keep working. To stop them conflicting on later updates, move each one's
  namespace, its `validation` keys and its `shell.nav` label from every language's `core.json` to
  its `app.json` (`pnpm test` reports a key you left in both).
- **Public pages and signed-in visitors:** if you added your own signed-in checks to public
  pages (`mightBeSignedIn()` in a header or a call to action), move them to links that go through
  `/sign-in` or `/sign-up` (`StartLink`, `signUpHref()`), or those pages keep rendering per
  request. A test that signs in as a second person must sign the first one out first: the proxy
  now sends a signed-in visitor of `/sign-in` into the app.
- **Admins and billing:** after updating, admins can't buy, change or cancel the plan. In each
  organization where an admin should, an owner ticks "Can manage billing" next to them in
  Settings > Members. Nothing in the database changes.
- **Search and share metadata:** a public page of your own should return `pageMetadata()`
  (with its `path`, `locale`, `title` and `description`) from `generateMetadata`, or it keeps
  the site's default share preview and has no canonical address. Once your real terms and privacy policy replace the
  templates, take their paths out of `PLACEHOLDER_LEGAL_PAGES`; the `placeholder` prop now
  takes `isPlaceholderLegalPage(...)`.
- **Roles:** `ROLES` in `src/lib/auth/roles.ts` now holds five roles, and the auth client is
  given the roles (`organizationClient(organizationAccess)` in `src/lib/auth/client.ts`). Your
  features' actions that create records should check `records: ["create"]`, as
  `createProject()` does, or viewers can create them; a feature generated before this version
  doesn't. Better Auth's `membershipLimit` is now unlimited and the plan's member limit is
  checked in the organization hooks instead (viewers take no seat): keep that if you changed
  either. If you translated the "roles" messages, add `billing` and `viewer`.
- **Permissions:** your features keep working: `requireOrgRole()` and `to: { minimumRole }`
  still exist, deprecated. Move them to permissions when convenient, usually
  `requirePermission({ records: ["manage-any"] })` where you had `requireOrgRole("admin")` for
  records, or the statement that matches what the check guards. If you changed what a role may do
  in Better Auth's organization plugin, make the same change to its row in
  `src/lib/auth/permissions.ts` (the plugin now takes its roles from there) and in the table in
  `permissions.test.ts`. If you edited `src/lib/auth/roles.ts`, the settings pages or the
  dashboard, merge them by hand: their checks moved to `hasPermission()`.
- **Data export:** every table you added needs a line in `src/lib/data-export/tables.ts`, or
  `pnpm test` fails and names it: `in: ["organization"]` with an exporter in
  `organizationExporters` for an organization's records (copy `src/features/projects/export.ts`
  and `export-rows.ts`), `in: ["account"]` with one in `accountExporters` for data about a
  person, otherwise `notExported` and why. `src/app/[locale]/(setup)/account/page.tsx` has a new
  "Your data" section and `src/app/[locale]/(app)/settings/organization/page.tsx` an
  "Organization data" one; merge them by hand if you edited the pages.
- **Refunds:** run `pnpm db:migrate` (two columns on `billing_purchase`), and add
  `charge.refunded` and `charge.dispute.closed` to your Stripe webhook endpoint (or run
  `pnpm billing:setup --webhook <url>` again). A feature of yours that reads `billing_purchase`
  should now leave out rows with `refundedAt`. If you added a billing provider, map its refunds to
  `purchase.refunded`, and give any `BillingStoreTx` of your own a `refundPurchase`.
- **Product analytics:** run `pnpm db:migrate` (a new table, `analytics_opt_out`); nothing is
  collected until you set `ANALYTICS_PROVIDER`. A new message area, `analytics`: a language you
  added needs `analytics.json` too. `src/app/[locale]/layout.tsx` renders the new `everyPage` list
  and `src/lib/auth/server.ts` calls the new auth hooks; merge them by hand if you edited them. If
  you turn it on, say so on your privacy page.
- **Agent skills:** take `.agents/skills/` and `.claude/skills/` as they are. The skills point
  at the kit's files; where you've renamed or removed one, `pnpm test` names the skill to adjust.
- **Agent instructions:** rules you added to `CLAUDE.md` belong in `AGENTS.md` now (keep it under
  32 KiB; `pnpm test` checks). Take the kit's `CLAUDE.md`, `AGENTS.md`, `docs/architecture.md` and
  `docs/dependencies.md`, then move your additions over; folder notes go in
  `docs/architecture.md`. A skill of your own in `.claude/skills/` moves to `.agents/skills/` with a
  pointer left behind, as `visual-qa` shows.
- **Changelog:** `SLUG`, `showsDrafts` and `newestFirst` moved from `src/features/blog/post.ts`
  to `src/lib/content/entries.ts`, and the blog's file reading and RSS writing to
  `src/lib/content/`; if you changed those in your copy, carry the change over. If you added
  links to the footer through `marketingLinks`, they stay in the header too; `footerLinks` is for
  the footer alone. Delete the example entries in `src/content/changelog/` (or the whole
  changelog, `docs/changelog.md`) when you update.
- **Billing setup:** nothing to change. Prices you created by hand keep working; the command
  doesn't know them (they have no lookup key), so it creates its own unless you give your prices
  the lookup keys it uses (`deftbeam_pro_monthly`, ..., from `site.name`) in the Dashboard first.
  The Stripe webhook should also send `checkout.session.async_payment_succeeded` if you sell
  one-time purchases (it was in `docs/billing.md`, "One-time purchases", but not in the list).
- **Security headers:** anything your own code loads from another site (a script, an embed, an
  upload straight to storage) needs an entry in `cspSources` (`src/lib/security/csp-sources.ts`),
  or the browser blocks it; check the browser console on those pages after updating.
  `Strict-Transport-Security` includes subdomains: make sure every subdomain serves HTTPS.
  `src/proxy.ts` and `next.config.ts` changed; merge them by hand if you edited them.
- **Error reporting:** nothing to install. New variables `ERROR_REPORTING` (default `console`, so
  nothing changes until you set it), `SENTRY_DSN`, `ERROR_REPORTING_PII` and `APP_RELEASE`
  (`.env.example`). A new message area, `errors` (`src/i18n/messages/<locale>/errors.json`): a
  language you added needs that file too, and an entry in `app/global-error.tsx`. The server's
  log lines are worded differently (and are JSON in production), so anything that matched their
  old text, such as an alert on "failed after", needs the new wording.
- **Blog:** run `pnpm install` (adds `@next/mdx`, `@mdx-js/loader`, `@mdx-js/react`,
  `@types/mdx` and `@tailwindcss/typography`). `next.config.ts` wraps the config with
  `createMDX()`, `src/mdx-components.tsx` is new, and `globals.css` loads the typography plugin.
  `src/app/sitemap.ts` is now async and reads `sitemapPages`; if you added pages to it, keep them
  in `PUBLIC_PATHS`. Delete the example posts in `src/content/blog` before launch.
- **Vercel:** `vercel.json` now sets the build command, so every production build applies pending
  migrations before building. If you apply them another way, remove `buildCommand` there.

## 1.0.0 (2026-11-01)

First open-source release.

### Included

- **Next.js 16** with the App Router and Cache Components, React 19, TypeScript in strict mode,
  Tailwind CSS v4 and shadcn/ui, with light and dark mode.
- **Sign-in** (Better Auth): email and password with email verification and password reset,
  magic links, and Google and GitHub, each switched on by its environment variables.
- **Organizations**: owner, admin and member roles, email invitations and an organization
  switcher; every record belongs to an organization, and another organization's records are not
  found.
- **Subscription billing**: Stripe Checkout and Customer Portal, or a built-in local test provider
  (`BILLING_PROVIDER=local|stripe`); flat monthly and yearly plans whose limits are defined in
  `src/lib/billing/plans.ts` and enforced on the server; signed, idempotent webhooks as the only
  source of subscription state. Also one-time purchases, charges on the next invoice, and plans
  sold by your sales team ("Contact sales", `SALES_PLAN_IDS` and `STRIPE_SALES_PRICES`).
- **Email**: React Email templates, written to a local outbox by default, or sent through any SMTP
  server (QQ Mail, Gmail, Outlook and Microsoft 365 included, with password or OAuth2 login) or
  Resend; failed sends are retried.
- **Background jobs** with pg-boss in the same PostgreSQL database (`JOBS_RUNNER=app|worker|cron`):
  email retries and a daily cleanup.
- **Notifications**: a bell in the app with unread counts (also per organization in the switcher),
  emails for the same events, per-person choices in account settings, and one-click unsubscribe
  (`List-Unsubscribe` headers and a signed link that works signed out). Security and billing
  problems can't be turned off. `notify()` in `src/lib/notifications/server.ts` adds your own.
- **Languages**: English and Simplified Chinese (next-intl), including emails in each user's saved
  language.
- **Product shell**: sidebar, dashboard, account settings (profile, password, account deletion)
  and organization settings (name, members, billing).
- **Projects**, an example feature to copy, and `pnpm new:feature <name>` to copy it.
- **Marketing site**: landing page, pricing page, legal page templates, sitemap, robots and share
  image. Start buttons lead visitors to sign-up and people already signed in into the app
  (`StartLink`), and the sign-in and sign-up pages send signed-in visitors on.
- **Tooling**: `pnpm dev:setup`, `pnpm dev:doctor` (and `--production` to check a deployment's
  variables before deploying), `pnpm email:test`, `pnpm email:oauth`, unit
  tests (Vitest), end-to-end tests (Playwright), CI on GitHub Actions, Docker images
  (`Dockerfile`) and a Vercel configuration (`vercel.json`).
