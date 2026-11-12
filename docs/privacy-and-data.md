# Privacy and data export

People can download everything the product holds about them, as one file, from **Account >
Your data > Download my data**. It answers the GDPR's rights of access and portability
(articles 15 and 20) and similar laws without anyone writing an export by hand, and it's the
place to send someone who asks "what do you have on me?".

## What's in a person's export

One JSON file, `<product>-account-<date>.json`:

```json
{
  "format": "kitewell-export",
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
  the request. Organizations' data (their records, members, billing) isn't in it.
- **A few an hour per person**, so a loop can't load the database. The file streams as it's read,
  and a failure partway ends the download with an error rather than a cut-off file.

Product analytics events are kept by the analytics service, not the app; the export says whether
the person allows them, and the service's own tools answer requests for the events.

## Every table is decided

`src/lib/data-export/tables.ts` has one line for every table in `src/lib/db/schema.ts`: which
exports include it, or why none does. `src/lib/data-export/tables.test.ts` fails for a table
without a line, so adding a table means deciding whether its data belongs to a person. `pnpm
new:feature` adds the line for a generated feature's table, decided like the Projects table.

## Adding a feature's data

If a feature stores data about a person (not only about an organization):

1. Write its exporter, an `AccountExporter` (`src/lib/data-export/types.ts`): a section name and a
   `rows(userId)` that selects that user's rows and names each field it exports. Keep the field
   choice in a plain function with a unit test, as `src/features/account/export-rows.ts` does.
2. List it in `accountExporters` in `src/features/extensions.ts`.
3. Mark its table `in: ["account"]` in `src/lib/data-export/tables.ts`.

Leave out anything secret, anything about other people beyond what the person was shown, and
internal IDs nobody outside the app can use.

## Your privacy page

The privacy page (`src/app/[locale]/(marketing)/privacy`) is a placeholder until you write yours.
Say there that people can download their data from their account settings, and what you do with
requests the export doesn't answer (correcting or deleting data, the analytics service's events).
