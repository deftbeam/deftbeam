# Email

Emails are React components (`src/lib/email/templates/`) rendered with
[React Email](https://react.email) and sent by `sendEmail()` in `src/lib/email/send.ts`.

## Transports

| `EMAIL_TRANSPORT`  | Where emails go                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `outbox` (default) | JSON files in `.outbox/`, with their links printed in the dev server terminal. For development and the end-to-end tests |
| `smtp`             | Any SMTP server, through [Nodemailer](https://nodemailer.com): Gmail, Outlook, Microsoft 365, QQ Mail or your own       |
| `resend`           | Sent through [Resend](https://resend.com); needs `RESEND_API_KEY`                                                       |

The app logs a warning if it runs in production with the outbox, because nothing is delivered.

## Setting up SMTP

Every SMTP provider is configured with environment variables only:

| Variable                   | Meaning                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| `SMTP_SERVICE`             | A known provider, which fills in the server: `gmail`, `outlook365`, `qq`, `hotmail`, ...  |
| `SMTP_HOST`                | The provider's SMTP server (instead of `SMTP_SERVICE`, or to override it)                 |
| `SMTP_PORT`                | `465` or `587` (default: the service's port, else `587`)                                  |
| `SMTP_SECURITY`            | `tls` (encrypted from the start) or `starttls`; defaults to `tls` on 465, else `starttls` |
| `SMTP_AUTH`                | `password` (default), `oauth2`, or `none` for a relay that trusts your server's IP        |
| `SMTP_USER`                | The mailbox address you sign in with                                                      |
| `SMTP_PASSWORD`            | The password, app password or authorization code (`SMTP_AUTH=password`)                   |
| `SMTP_OAUTH_CLIENT_ID`     | OAuth2 client ID (`SMTP_AUTH=oauth2`)                                                     |
| `SMTP_OAUTH_CLIENT_SECRET` | OAuth2 client secret                                                                      |
| `SMTP_OAUTH_REFRESH_TOKEN` | A refresh token for the mailbox, obtained once when you authorize the app                 |
| `SMTP_OAUTH_TOKEN_URL`     | The provider's token endpoint; leave empty for Google                                     |
| `SMTP_OAUTH_SCOPE`         | Scope sent when refreshing the token; needed for Microsoft                                |

Connections are always encrypted and the server's certificate is always checked: with
`starttls`, a server that doesn't offer STARTTLS is refused rather than used in plain text.

`SMTP_SERVICE` accepts any name, alias or email domain from
[Nodemailer's list of about 90 providers](https://github.com/nodemailer/nodemailer/blob/master/lib/well-known/services.json),
case-insensitively: `gmail`, `outlook365`, `hotmail`, `qq`, `qqex` (Tencent Exmail), `126`, `163`,
`aliyun`, `zoho`, `ses`, `sendgrid`, `mailgun`, `postmark` and more. The app refuses to start with a
name it doesn't know.

Most providers only send from the mailbox you sign in with, so set `EMAIL_FROM` to that address
(the display name is free): `EMAIL_FROM=YourApp <you@gmail.com>`.

After changing these settings, send yourself a test email:

```bash
pnpm email:test you@example.com
```

It uses the app's own sending code and settings, and when sending fails it explains the likely
cause (for example "QQ Mail needs the authorization code, not your QQ password", or a blocked
port).

### Gmail and Google Workspace

With an **app password** (needs 2-Step Verification on the account; Workspace admins can turn app
passwords off):

```bash
EMAIL_TRANSPORT=smtp
SMTP_SERVICE=gmail
SMTP_USER=you@gmail.com
SMTP_PASSWORD=<16-character app password>
EMAIL_FROM=YourApp <you@gmail.com>
```

With **OAuth2**:

1. In the [Google Cloud console](https://console.cloud.google.com), create a project and set up
   its OAuth consent screen (Google Auth Platform). Choose **Internal** for a Google Workspace
   mailbox, or **External** for a gmail.com address.
2. For an External app, set the publishing status to **In production**. Refresh tokens of apps
   left in "Testing" expire after 7 days, and sending stops. Google shows an "unverified app"
   warning when you sign in; that's expected for an app only you use.
3. Create an OAuth client ID of type **Desktop app**, and put its ID and secret in `.env` as
   `SMTP_OAUTH_CLIENT_ID` and `SMTP_OAUTH_CLIENT_SECRET`.
4. Run the command below, sign in with the sending mailbox, and paste the lines it prints into
   `.env`:

   ```bash
   pnpm email:oauth google
   ```

The result looks like this:

```bash
EMAIL_TRANSPORT=smtp
SMTP_SERVICE=gmail
SMTP_AUTH=oauth2
SMTP_USER=you@gmail.com
SMTP_OAUTH_CLIENT_ID=...apps.googleusercontent.com
SMTP_OAUTH_CLIENT_SECRET=...
SMTP_OAUTH_REFRESH_TOKEN=...
```

Gmail sends as the signed-in account unless the `EMAIL_FROM` address is one of its "Send mail
as" addresses.

### Outlook.com and Microsoft 365

Microsoft is retiring password logins for SMTP, so use **OAuth2**:

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), open App registrations >
   New registration. For Microsoft 365, allow accounts in your organization only; for a personal
   Outlook.com or Hotmail address, allow personal Microsoft accounts. Add the redirect URI
   `http://localhost:3999/oauth/callback` with the platform **Web**.
2. Under API permissions, add the delegated permissions `SMTP.Send` and `offline_access`.
3. Under Certificates & secrets, create a client secret. Put the application (client) ID and the
   secret's value in `.env` as `SMTP_OAUTH_CLIENT_ID` and `SMTP_OAUTH_CLIENT_SECRET`. Note the
   secret's expiry date: when it expires, sending stops until you create a new one.
4. For Microsoft 365, make sure **Authenticated SMTP** is enabled for the sending mailbox (Microsoft
   365 admin center > the user > Mail > Manage email apps).
5. Run the command, sign in with the sending mailbox, and paste the lines it prints into `.env`.
   Use your directory (tenant) ID for Microsoft 365, or `consumers` for Outlook.com and Hotmail:

   ```bash
   pnpm email:oauth microsoft --tenant <tenant ID>
   ```

The result looks like this:

```bash
EMAIL_TRANSPORT=smtp
SMTP_SERVICE=outlook365
SMTP_AUTH=oauth2
SMTP_USER=you@yourcompany.com
SMTP_OAUTH_REFRESH_TOKEN=...
SMTP_OAUTH_TOKEN_URL=https://login.microsoftonline.com/<tenant ID>/oauth2/v2.0/token
SMTP_OAUTH_SCOPE=https://outlook.office.com/SMTP.Send offline_access
```

If port 3999 is taken, pass `--port 4001` (and register that redirect URI instead). The command uses
PKCE and checks the sign-in's `state`, so a redirect it didn't start is ignored. Keep the refresh
token secret: it can send email as the mailbox. If it ever leaks, remove the app's access in the
account's security settings and run the command again.

### QQ Mail

1. In QQ Mail, open Settings > Account and turn on the **SMTP service**, then generate an
   **authorization code**. It is used instead of your QQ password.
2. Set:

   ```bash
   EMAIL_TRANSPORT=smtp
   SMTP_SERVICE=qq
   SMTP_USER=12345678@qq.com
   SMTP_PASSWORD=<authorization code>
   EMAIL_FROM=YourApp <12345678@qq.com>
   ```

For QQ Enterprise Mail (Tencent Exmail) use `SMTP_SERVICE=qqex`.

### Any other SMTP server

Use its `SMTP_SERVICE` name if it's in the list above, or set `SMTP_HOST` and `SMTP_PORT`, plus
the login your provider documents (Amazon SES, Mailgun, Postmark,
SendGrid, Zoho, 163.com, your own Postfix, ...). For a relay that accepts mail from your server's
IP without a login, set `SMTP_AUTH=none`.

## Setting up Resend

1. Create an account and **verify your sending domain** (Domains > Add domain; add the DNS
   records it shows). Until it's verified, Resend only delivers to your own address.
2. Create an API key with sending access.
3. Set:

   ```bash
   EMAIL_TRANSPORT=resend
   RESEND_API_KEY=re_...
   EMAIL_FROM=YourApp <hello@yourdomain.com>
   ```

   `EMAIL_FROM` must use the verified domain.

## The emails

| Email               | Sent when                                                                  | Template                  |
| ------------------- | -------------------------------------------------------------------------- | ------------------------- |
| Confirm your email  | Sign-up, or signing in before confirming                                   | `auth-emails.tsx`         |
| Reset your password | Forgot password                                                            | `auth-emails.tsx`         |
| Password added      | An account without a password got one, to its owner                        | `auth-emails.tsx`         |
| Account exists      | Someone signs up with an address that has an account                       | `auth-emails.tsx`         |
| Your sign-in link   | Magic link sign-in                                                         | `auth-emails.tsx`         |
| Welcome             | Email confirmed, or account created via a sign-in provider or a magic link | `auth-emails.tsx`         |
| Invitation          | An admin invites someone                                                   | `organization-emails.tsx` |
| Payment failed      | A subscription payment fails (to those who see billing)                    | `billing-emails.tsx`      |
| Notifications       | Someone joins or is removed, for people who want them by email             | `notification-emails.tsx` |

Notification emails follow each person's choices and carry one-click unsubscribe headers; see
[notifications.md](notifications.md). To tell people about something new, add a notification type
there rather than a separate email.

All of them use `ActionEmail` (`action-email.tsx`): a heading, a sentence, one button and the raw
link. Their text is under `emails` in `src/i18n/messages/`, and each goes out in the recipient's
saved language (invitations in the inviter's); see [i18n.md](i18n.md). Restyle that one component to rebrand every email. Email clients ignore external CSS,
which is why its styles are inline.

## Adding an email

1. Add its text under `emails` in `src/i18n/messages/<locale>/app.json`, which kit updates never change,
   for every language (subject, heading, body, ...).
2. Add a component next to the others, built from `ActionEmail` (or from React Email's
   components for something custom). Like the others, it takes `t` and `locale`.
3. Send it from server code, in the recipient's saved language:

   ```ts
   const locale = localeOf(user);
   const t = await getTranslator(locale);
   await sendEmail({
     to: user.email,
     subject: t("emails.report.subject"),
     react: ReportEmail({ url, t, locale }),
   });
   ```

4. If it's sent from a request users can trigger repeatedly, wrap it in `after()` from
   `next/server` so it doesn't slow the response; see `queueEmail` in
   `src/lib/auth/extension.ts`.

## When sending fails

An email is sent immediately. If that fails, because the provider is down, a connection times out
or a login is rejected, the rendered email is queued and retried four more times over about an
hour, then the failure is logged. `sendEmail()` throws only if the email can't even be queued.
The retries run wherever background jobs run ([jobs.md](jobs.md)).

To see a retry locally, make the outbox fail once for an address with
`touch .outbox/fail-next/ada@example.com` (create the folder first); the next email to it fails,
and the retry delivers it a moment later.

## Why auth emails are sent after the response

Auth emails go out with `after()`, once the response has been sent. If the response waited for
the email, "we sent you a link" would be measurably slower than "no such account", which would let
anyone find out which addresses have accounts.
