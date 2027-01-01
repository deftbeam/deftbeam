# Notifications

When something happens that people should know about, the app tells them in two ways: a
notification under the bell in the top bar, and an email. Each person chooses, per kind of
notification, which of the two they want, in **Account settings > Notifications**. Kinds that
matter for security or money (a failed payment, for example) are always sent and can't be turned
off.

Everything is stored in your PostgreSQL database. There's no extra service to run locally or in
production, and nothing to configure.

## What's included

| Type                            | Sent to           | In the app | Email | Can be turned off |
| ------------------------------- | ----------------- | ---------- | ----- | ----------------- |
| `invitationAccepted`            | Owners and admins | On         | On    | Yes               |
| `memberRemoved`                 | Owners and admins | On         | Off   | Yes               |
| `paymentFailed`                 | `billing: view`   | On         | On    | No (essential)    |
| `organizationExported`          | The other owners  | On         | On    | No (essential)    |
| `organizationDeletionScheduled` | Every owner       | On         | On    | No (essential)    |

"On" and "Off" are the defaults until someone changes them. The person who caused a notification
isn't told about it (accepting an invitation doesn't notify you), except of a scheduled deletion.
Only current members of the organization are told.

## The bell and the page

The bell shows the newest 20 notifications of the **active organization** and how many are
unread; **Unread** in it shows the newest 20 of those. Opening one marks it read and goes to the
page it's about. The organization switcher shows a dot when other organizations have unread
notifications, and the count next to each one.

**View all** opens `/notifications`, with every notification of the active organization, 25 to a
page. Its filters are in the address: `?status=unread` and `?type=<type>`. **Mark all as read**, in
the bell and on the page, covers the whole organization, not only what a filter shows. While
someone acts on the person's behalf (`onBehalfSources` in `src/lib/events/listeners.ts`; none by
default), nothing is marked read: it's still news to the person.

The bell loads from `GET /api/notifications` (`?unread=1` for unread ones only) when a page opens,
when it's opened itself and once a minute while the tab is visible, so there's no websocket server
to run and it works on every host, Vercel included. Notifications are kept for 90 days
(`NOTIFICATION_DAYS` in `src/lib/notifications/types.ts`); the daily cleanup job removes older ones
([jobs.md](jobs.md)).

## Unsubscribing

Every email that can be turned off has an **Unsubscribe** link and the `List-Unsubscribe` and
`List-Unsubscribe-Post` headers. Gmail and Yahoo require those headers from bulk senders, and mail
apps show their own "Unsubscribe" button for them.

- The headers point at `POST /api/notifications/unsubscribe?token=...` (one-click unsubscribe,
  RFC 8058). Mail providers call it without cookies.
- The link in the email opens `/unsubscribe?token=...`, a page that asks before it unsubscribes,
  because link scanners open every link in an email.
- Both turn off that one type of email for that one person, signed out. The token is signed with
  `BETTER_AUTH_SECRET` (`src/lib/notifications/unsubscribe.ts`) and doesn't expire, so a link in
  an old email keeps working. Changing the secret invalidates old links.
- In-app notifications stay on. People turn emails back on in their account settings.

Essential types have neither the link nor the headers.

## Adding a type

1. List it in `src/lib/notifications/types.ts`: whether it's essential, its default channels, and
   the page it links to. `href` is a path, or a function of the notification's `data` to open the
   record it's about:

   ```ts
   projectCreated: {
     essential: false,
     defaults: { inApp: true, email: false },
     href: ({ projectId }) =>
       projectId ? `/projects/${encodeURIComponent(projectId)}` : "/projects",
   },
   ```

   Keep the fallback: a notification stored before you added the value doesn't have it. A link that
   would leave your site opens the dashboard instead.

2. Add its `label` (shown in the settings, "Notify me when ..."), `title` and `body` under
   `notifications.types.<type>` in every language's `src/i18n/messages/<language>/app.json`, which
   kit updates never change. The
   title and body can use the values you pass as `data`, and `{organization}`, always included.
3. Call `notify()` from `src/lib/notifications/server.ts` where it happens:

   ```ts
   import { after } from "next/server";
   import { notify } from "@/lib/notifications/server";

   // After the response, so a slow email never delays the action.
   after(() =>
     notify({
       type: "projectCreated",
       organizationId: organization.id, // from requireOrg(), never from the browser
       to: { permission: { member: ["update"] } }, // and/or userIds: [...]
       except: user.id, // don't tell whoever did it
       data: { name: project.name, projectId: project.id },
     }),
   );
   ```

   It writes the in-app notifications and sends the emails each person wants, in their language.
   Delivery problems are logged, not thrown. Emails go through `sendEmail()`, so a failed send is
   retried by the job queue.

   From a background job, which can't import `notify()`'s server-only modules, call
   `notifyMembers()` from `src/lib/notifications/members.ts` with the job's `db` and `env` and a
   `sendEmail` that renders the email and queues it (`renderEmail()`, then `enqueue(emailJob, ...)`).

The standard email shows the title and body with a button to the same page. For an email of its
own, pass `email: ({ t, locale, url, data }) => ({ subject, react })` to `notify()`, as
`src/features/billing/notifications.ts` does for failed payments.

An email's link opens its page in the organization the email is about (`organizationHref()` in
`src/lib/auth/callback-url.ts`). Someone working in another of their organizations is asked before
switching. Use it for the links of emails you send another way, too.

Removing a type later is safe: stored notifications of a type that no longer exists aren't shown or
counted.

## Where it lives

| Path                                    | What                                                                |
| --------------------------------------- | ------------------------------------------------------------------- |
| `src/lib/notifications/types.ts`        | The types, their defaults, `channelsFor()` and `notificationHref()` |
| `src/lib/notifications/server.ts`       | `notify()` and `turnOffEmail()`                                     |
| `src/lib/notifications/unsubscribe.ts`  | Signed unsubscribe tokens                                           |
| `src/lib/db/notification-schema.ts`     | The `notification` and `notification_preference` tables             |
| `src/features/notifications/`           | The bell, the settings form, the unsubscribe page's form            |
| `src/app/[locale]/(app)/notifications/` | The page with all of them                                           |
| `src/app/api/notifications/`            | The bell's API, marking read, one-click unsubscribe                 |
| `src/app/[locale]/(auth)/unsubscribe/`  | The unsubscribe page                                                |
