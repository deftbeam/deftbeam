# Privacy and data export

Two downloads, each one JSON file:

- **A person's**, from **Account > Your data > Download my data**: everything the product holds
  about them. It answers the GDPR's rights of access and portability (articles 15 and 20) and
  similar laws without anyone writing an export by hand, and it's the place to send someone who
  asks "what do you have on me?".
- **An organization's**, from **Settings > Organization > Export organization data**, for its
  owners: everything the organization holds, to keep, audit or move. It's the answer to "can we
  get all our data out if we leave?" in a customer's security review.

## What's in a person's export

One JSON file, `<product>-account-<date>.json`:

```json
{
  "format": "deftbeam-export",
  "version": 1,
  "kind": "account",
  "exportedAt": "2026-11-11T08:00:00.000Z",
  "sections": {
    "profile": [{ "name": "Ada", "email": "ada@example.com", "emailVerified": true, ... }],
    "signInMethods": [{ "method": "google", "linkedAt": "..." }],
    "sessions": [{ "device": "Mozilla/5.0 ...", "ipAddress": "...", "signedInAt": "...", ... }],
    "memberships": [{ "organization": "Acme", "role": "owner", "joinedAt": "..." }],
    "notifications": [{ "organization": "Acme", "type": "memberJoined", "data": {}, ... }],
    "notificationPreferences": [{ "type": "memberJoined", "inApp": true, "email": false }],
    "usageAnalytics": [{ "includeMyUsage": true }]
  }
}
```

- **Keys** are in English and stay the same across languages: the file is for programs as much as
  for people. Dates are ISO 8601, in UTC.
- **`version`** changes only when a reader of the file would have to change too; new sections and
  fields can appear at any time, so readers should ignore what they don't know.
- **Never included:** the password hash, sign-in tokens, OAuth access and refresh tokens, and the
  sign-in links and codes in `verification`. Each section names its fields one by one, and the
  writer (`src/lib/data-export/write.ts`) also drops any field named like a secret
  (`SECRET_FIELDS`), however deep.
- **Only the person's own rows:** every section reads by the user ID from the session, never from
  the request. Organizations' data (their records, members, billing) isn't in it. A session that
  belongs to someone else, such as a support person signed in as them, is left out: a module that
  creates such sessions adds a condition to `ownSessionConditions` in `src/lib/auth/extensions.ts`.
- **A few an hour per person**, so a loop can't load the database. The file streams section by
  section, and a failure partway ends the download with an error rather than a cut-off file.

Product analytics events are kept by the analytics service, not the app; the export says whether
the person allows them, and the service's own tools answer requests for the events.

## What's in an organization's export

`<product>-organization-<name>-<date>.json`, in the same format with `"kind": "organization"`:

| Section        | What's in it                                                                        |
| -------------- | ----------------------------------------------------------------------------------- |
| `organization` | Name, slug, logo, created                                                           |
| `members`      | Each member's name, email, role and join date                                       |
| `invitations`  | Pending invitations: email, role, sent, expires                                     |
| `subscription` | The plan, its status, interval, quantity, period end, scheduled cancellation, trial |
| `purchases`    | One-time purchases: product, units, when, and refunds or lost chargebacks           |
| `projects`     | Each project's fields and its creator's email                                       |

- **Owners only**, the same as deleting the organization: the file holds every member's email
  and every record. Anyone else gets 404, as if there were nothing there, and sees no button.
  The organization is the session's active one, never one named in the request.
- **The other owners are told**, in the app and by email, with an `essential` notification
  (`organizationExported`) that can't be turned off: a full export is how data leaves with
  someone who's about to go. It's also recorded as the `organization.exported` event.
- **Never included:** members' sessions, notifications and their other organizations;
  invitations' IDs (they're the links that accept them); the payment provider's IDs for the
  customer, subscription and purchases. Invoices and payment history are in the provider's
  portal, which Settings > Billing links to.
- **A few an hour per organization.**

## Every table is decided

`src/lib/data-export/tables.ts` has one line for every table in `src/lib/db/schema.ts`: which
exports include it (`"account"`, `"organization"`, or both), or why none does.
`src/lib/data-export/__tests__/tables.test.ts` fails for a table without a line, so adding a table
means deciding where its data goes. `pnpm new:feature` adds the line for a generated feature's
table, decided like the Projects table.

## Adding a feature's data

An organization's records go in its export. `pnpm new:feature` does all of this for a generated
feature, copied from the Projects one (`src/features/projects/export.ts` and `export-rows.ts`);
when you change the table's columns, decide in `export-rows.ts` which ones go in the file.

1. Write its exporter, an `OrganizationExporter` (`src/lib/data-export/types.ts`): a section name
   and a `rows(organizationId)` that selects that organization's rows and names each field it
   exports. Keep the field choice in a plain function with a unit test.
2. List it in `organizationExporters` in `src/features/extensions.ts`.
3. Mark its table `in: ["organization"]` in `src/lib/data-export/tables.ts`.

Data about a person (not only about an organization) goes in theirs the same way: an
`AccountExporter` with `rows(userId)`, listed in `accountExporters`, its table `in: ["account"]`
(see `src/features/account/export-rows.ts`).

Leave out anything secret, anything about other people beyond what the reader was shown, and
internal IDs nobody outside the app can use (refer to people by email instead). Each section is
read into memory whole before it's written; a table that can hold millions of rows per
organization is better split into sections by period.

## Your privacy page

The privacy page (`src/app/[locale]/(marketing)/privacy`) is a placeholder until you write yours.
Say there that people can download their data from their account settings, that an
organization's owners can download its data, members' emails included, and what you do with
requests the exports don't answer (correcting or deleting data, the analytics service's events).
