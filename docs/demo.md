# Public demo

A deployment can run as a public demo: anyone opens it, clicks **Start the live demo**, and
lands in a private sandbox with sample data, signed in as its owner, no account needed. It's how
you show the product to people who'd rather click around than read about it.

One environment variable turns it on, and it's off by default. A product built from this code
never needs it: leave `DEMO_MODE` unset and none of the demo shows, or remove it (see the end).

All of it lives in `src/features/demo/`, plus `src/lib/auth/demo/demo.ts` (the sandbox accounts),
`src/lib/email/demo.ts` (the inbox) and `src/lib/email/gallery.tsx` (the email previews).

## What a visitor gets

1. **`/demo`**: what's inside and one button. The home page's and header's "Get started" lead
   here, and the sign-in and sign-up pages offer the same button instead of their forms.
2. **A sandbox**: an organization ("Acme Robotics") with the visitor as owner, a teammate, a
   pending invitation, two projects and a notification, in the language they were browsing in.
   The people's and the company's names are the same in every language (proper names aren't
   translated, `docs/i18n.md`); the projects and the rest are in the visitor's language.
   It stays inside the Free plan's limits (3 seats, 3 projects), so the first things they try
   lead to a limit and then to the upgrade.
3. **Things to try**, on the dashboard: create a project up to the limit, upgrade with the test
   card, invite a teammate, view the app as the admin teammate, switch language, check the inbox.
   It replaces the "Get started" card.
4. **A banner** on every sandbox page: how long the sandbox lasts, a link to the inbox, **View
   as** (the sandbox's other members, to see the app with their role), and your call to action
   (`DEMO_CTA`, `DEMO_CTA_URL`). As anyone but the owner, it says who the visitor is and offers
   **Back to** the owner.
5. **An inbox** (`/inbox`): every email the app would have sent for the sandbox, kept instead of
   sent and shown as its recipient would see it. An invitation can be opened as the person it was
   sent to: the visitor becomes them (a sandbox account created on the spot), accepts, sees the
   app as a member, and goes back to the owner from the banner.
6. **`/demo/emails`**: every email template, rendered with sample data in the page's language,
   linked from the inbox.

## Settings

| Variable       | Meaning                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------ |
| `DEMO_MODE`    | `true` makes the deployment a public demo; default `false`                                 |
| `DEMO_CTA_URL` | Where the banner and `/demo` buttons lead (your GitHub page, your store); required when on |
| `DEMO_CTA`     | The button's label: `github` ("Star on GitHub", default) or `buy` ("Get the code")         |

`DEMO_MODE` is read when the app is built as well as when it runs (marketing pages are
prerendered), so set it for both, as with every variable.

## Deploying a demo

Deploy it like any other copy of the app ([deployment.md](deployment.md)), as its own deployment
with its own database, then:

1. **Billing in Stripe's test mode.** Create a Stripe account (or use yours) and stay in **test
   mode**: create the products and prices, the webhook endpoint and the variables exactly as
   [billing.md](billing.md) describes, with test keys (`sk_test_...`). Visitors then pay with the
   card `4242 4242 4242 4242`, and the billing page says so. Never use live keys on a demo. (The
   local test provider only works on localhost, so a deployed demo needs Stripe.)
2. **Email**: nothing to set up. In demo mode `sendEmail()` keeps a sandbox's emails for its
   inbox and drops the rest; no transport ever runs, so `EMAIL_TRANSPORT` can stay at its
   default.
3. **Sign-in providers**: leave Google and GitHub unset; demo mode hides them anyway.
4. **Jobs**: the daily cleanup deletes expired sandboxes, so the job runner must be running
   ([jobs.md](jobs.md)).
5. Set `DEMO_MODE=true`, `DEMO_CTA_URL` and, if you like, `DEMO_CTA=buy`.

## How it stays safe on a public server

- **Sandboxes are private.** Each visitor's data lives in their own organization, behind the
  same tenant checks as everything else. Nobody sees anyone else's changes.
- **Nothing leaves the server.** No email is sent, so the demo can't be used to send invitations
  to real people, and no sign-in provider is offered. An email is kept only for the sandbox it
  belongs to: the sandbox of the account whose action sent it (an invitation, a code sent to a new
  address), or else of the account it's addressed to. Never by the recipient's address alone:
  every sandbox uses the same made-up domain, so two sandboxes can invite the same address.
- **Invitations stay in their sandbox.** Only an account of the inviter's sandbox can accept an
  invitation (`beforeAcceptInvitation` in `src/lib/auth/server.ts`), so an address another
  sandbox already uses gets it nowhere, even with the invitation's link.
- **Made-up addresses only.** Invitations take only addresses ending in `@example.com`
  (`src/lib/auth/demo/address.ts`): what a visitor types is kept in their sandbox and becomes a demo
  account when opened, so a real person's address has no place there.
- **No accounts to take over.** Sign-up, magic-link sign-up and sign-in providers are off. A
  sandbox's accounts have no password anyone knows: each switch sets a new random one and signs
  in with it at once, so the session is the only way in, and signing out ends the visit. Opening
  an invitation creates an account for the invited address inside the sandbox, deleted with it;
  an address another sandbox already uses can't be opened.
- **Limits.** One visitor (by IP address, stored only as a keyed hash) can start 5 sandboxes an
  hour, and at most 1,000 sandboxes live at once (`src/features/demo/limits.ts`). The checks
  aren't locked, so two clicks at the same moment can both pass; they exist to stop floods.
  A visitor still signed in to a live sandbox who clicks **Start the live demo** again goes back
  to it: no new sandbox is made.
- **Everything is deleted after 24 hours.** The daily cleanup deletes each expired sandbox's
  accounts (the ones it created later too) and organization, which deletes everything the
  organization owns, its inbox included, after features have deleted what they keep elsewhere
  (see below). A Stripe test subscription left behind keeps sending webhooks for an organization
  that's gone; they're acknowledged and ignored.

## Adding your features' sample data

A sandbox should show your product, not only the kit. Add a function to `demoSeeders` in
`src/features/extensions.ts`; it runs after the organization, its members and the sample
projects exist, with the sandbox's IDs, language and translator (`DemoSandbox` in
`src/features/demo/types.ts`):

```ts
export async function seedDemoReports({ organizationId, ownerId, t, now }: DemoSandbox) {
  await db.insert(report).values({
    organizationId,
    title: t("demo.sample.reports.weekly"),
    createdById: ownerId,
    createdAt: now,
  });
}
```

Put its text in `src/i18n/messages/<locale>/demo.json`. Keep it within the Free plan's limits,
and don't seed anything that reaches outside the server (webhook URLs, identity providers): a
demo must never fetch an address a visitor typed.

## Deleting what a feature keeps outside the database

The cleanup deletes a sandbox's organization and accounts straight from the database, so rows
cascade but your features' own deletion code doesn't run. If a feature keeps something
elsewhere for a sandbox, such as uploaded files in object storage, add a function to
`sandboxCleanups` in `src/lib/jobs/sandbox-cleanup.ts`. It gets the expired sandboxes'
organization and account IDs, and runs before their rows are deleted, while you can still look
up what belongs to them:

```ts
export const deleteSandboxFiles: SandboxCleanup = async (
  { organizationIds, userIds },
  { env, db },
) => {
  const rows = await db
    .select({ key: file.key })
    .from(file)
    .where(or(inArray(file.organizationId, organizationIds), inArray(file.userId, userIds)));
  await storageFor(env).delete(rows.map((row) => row.key));
};
```

It's job code, so it uses the `env` and `db` it's given ([jobs.md](jobs.md)). If it throws,
nothing is deleted and the next daily run tries again, so make it safe to repeat.

## Testing

`pnpm test:e2e:demo` builds the app with `DEMO_MODE=true` and runs `e2e-demo/` against it
(`playwright.demo.config.ts`). Run it after `pnpm test:e2e`, not at the same time: both build into
`.next`. CI runs both.

## Removing the demo

If your product will never run a demo: delete `src/features/demo/`, `src/lib/auth/demo/demo.ts`,
`src/lib/email/gallery.tsx`, `src/app/[locale]/(marketing)/demo/`, `e2e-demo/` and
`playwright.demo.config.ts`; remove the demo's lines from `src/features/extensions.ts`, the
`DEMO_*` variables from `src/lib/env/schema.ts` and `.env.example`, the `"demo"` message area
from `src/i18n/messages.ts` and its files, and the `DEMO_MODE` checks the compiler then points
to. Drop the `demo_sandbox` table with `pnpm db:generate` after removing `demo-schema.ts`.
