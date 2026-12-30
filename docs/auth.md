# Authentication

Deftbeam uses [Better Auth](https://www.better-auth.com). All of its configuration is in
`src/lib/auth/server.ts`; the rest of the app reaches it only through the helpers in
`src/lib/auth/`.

## What's included

| Feature            | Notes                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Email and password | 8+ characters; the email must be confirmed before signing in             |
| Email confirmation | Signing in unconfirmed re-sends the link; confirming signs you in        |
| Magic links        | One-time, expire after 5 minutes; also create the account for new emails |
| Password reset     | Link expires after 1 hour; a reset signs the account out everywhere      |
| Sign-in providers  | Google and GitHub; each button appears only when both of its             |
|                    | credentials are set                                                      |
| Password change    | In `/account`; signs out the account's other devices                     |
| Setting a password | In `/account`, for accounts made by a magic link or a sign-in provider,  |
|                    | within 15 minutes of signing in; the owner is told by email              |
|                    | (`setFirstPassword()` in `session.ts`)                                   |
| Account deletion   | In `/account`, with the password if there is one; not for an only owner  |
| Rate limiting      | Better Auth's built-in limiter, on in production builds                  |
| Bot protection     | Cloudflare Turnstile on the sign-up, sign-in and password reset forms,   |
|                    | when `CAPTCHA_PROVIDER=turnstile` (see "Bot protection" below)           |

## Reading the session

Server code uses only these, from `src/lib/auth/session.ts`:

- `requireUser()`: the signed-in user, or a redirect to `/sign-in`.
- `getSession()`: the session or `null`, for pages that work either way.
- `requireOrg()` (in `organization.ts`): the user, their active organization and their role.
  Use it for anything inside the product; see [organizations.md](organizations.md).

Next.js 16 with Cache Components treats a session read as request-time data, so it must happen
inside a `<Suspense>` boundary. The `(app)` and `(setup)` layouts already wrap their pages in one.

`src/proxy.ts` redirects visitors without a session cookie to sign-in, remembering where they
were going. It only checks that a cookie exists, so it's a convenience, not a security check:
every page and action must still call `requireUser()` or `requireOrg()`. Add new signed-in route
prefixes to `SIGNED_IN_ROUTES` in `src/lib/routes.ts`.

## Using auth from a feature

Besides the session reads above, a feature needs at most these files of `src/lib/auth/`:

| File              | What it gives                                                                      |
| ----------------- | ---------------------------------------------------------------------------------- |
| `organization.ts` | `requireOrg()`, `requirePermission()`, `listOrganizations()`                       |
| `permissions.ts`  | `hasPermission()`: what a member may do (each role's permissions are defined here) |
| `roles.ts`        | roles for ordering and showing them: `ROLES`, `hasRole()`, `primaryRole()`         |
| `client.ts`       | `authClient`: Better Auth in the browser                                           |
| `profile.ts`      | `setUserImage()`, `setOrganizationLogo()`                                          |

The sign-in pages also use `providers.ts`, `callback-url.ts` and `captcha/` (the bot check), the
invitation page `invitations.ts`, and the proxy `cookies.ts`. The rest is how auth works inside:
`server.ts` and `handler.ts` (Better Auth itself), the lists other modules add to
(`extension.ts`, `extensions.ts`, `client-extensions.ts`, `organization-roles.ts`), `demo/` (the
public demo's accounts) and `internal/` (the member rules, organization events and the cookie
prefix). Nothing outside `src/lib/auth/` imports from `internal/`: ESLint refuses it
(`eslint.config.mjs`).

## Sign-in providers

Each provider's button appears once its credentials are set in `.env` (both the ID and the
secret); leave them empty to hide it. Register this callback URL with each provider:

| Provider | Where to create the app                                                              | Callback URL                                     |
| -------- | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Google   | [Cloud Console > Credentials](https://console.cloud.google.com/apis/credentials)     | `<NEXT_PUBLIC_APP_URL>/api/auth/callback/google` |
| GitHub   | [Settings > Developer settings > OAuth Apps](https://github.com/settings/developers) | `<NEXT_PUBLIC_APP_URL>/api/auth/callback/github` |

Use separate apps for development and production; each allows only its own callback URL.
`pnpm dev:doctor` lists the providers that are switched on.

The provider variables are read by the running server, not at build time: one image can serve
different providers in each environment, and a restart is enough to switch one on or off. The
buttons are rendered per request for that reason (`socialButtons()` waits for the request with
`io()`), while the rest of the sign-in and sign-up pages stays prerendered.

A provider sign-in with an address that already has an account signs in to that account only
when the provider confirms the address is verified. Otherwise it's refused, so nobody can take
over an account through a provider that doesn't check email ownership.

### Adding a provider

Better Auth has many more providers built in (Discord, GitLab, LinkedIn, ...). To add one, add
an entry to `providers()` in `src/lib/auth/providers.ts`, its two variables to
`src/lib/env/schema.ts` and `.env.example`, and its callback URL to the table above. Its button
then follows the same rule: shown only when both variables are set.

## Common changes

- **Allow sign-in before confirming the email**: set `requireEmailVerification: false` in
  `server.ts`. Accepting invitations still requires a confirmed email.
- **Change the password length**: `minPasswordLength` in `server.ts` and `MIN_PASSWORD_LENGTH`
  in `src/features/auth/password-length.ts` (the form's instant check).
- **Call another Better Auth endpoint from the browser**: the ones the app doesn't use answer 404
  (`disabledPaths` in `server.ts`, and in an auth module's plugin for its own). Take the line out,
  and check first who may call it and for which organization. Then list it with that check in
  `src/lib/auth/__tests__/endpoints.ts`: its test fails while an endpoint a browser can call, or an
  input of one that names whom it acts on, isn't there, also after a Better Auth update or a new
  plugin. From server code, `auth.api` calls them without that.
- **Ask more of a session before it opens an organization**: `mayOpenOrganization` in an auth
  extension (`src/lib/auth/extension.ts`). `getSession()` asks it, so pages, actions and routes
  need no check of their own; Better Auth's organization endpoints read the session themselves, so
  the extension's plugin asks it there too.
- **Add a Better Auth plugin that adds tables or columns**: add it to `authExtensionPlugins`
  in `src/lib/auth/extensions.ts` (its browser half to `client-extensions.ts`) and to
  `scripts/auth-schema.config.mts`, then run `pnpm auth:generate`, `pnpm db:generate` and
  `pnpm db:migrate`. The schema generator can't load `server.ts` itself (it imports
  server-only modules), which is why that second file exists.

## Bot protection

Rate limits stop one address sending too many requests. They don't stop fake sign-ups, or
password guesses (credential stuffing), spread over many addresses. Bot protection makes each of
those requests carry a token from a check the browser must pass first.

It's off by default (`CAPTCHA_PROVIDER=none`), so local development and a fresh deploy need no
other account; `pnpm dev:doctor --production` recommends turning it on.

### Turning it on

1. In Cloudflare's dashboard, open **Turnstile**, add a widget for your domain (Managed mode)
   and copy its site key and secret key. Turnstile is free, with no request limit, and asks
   most people nothing.
2. Set the variables and restart the server:

   ```bash
   CAPTCHA_PROVIDER=turnstile
   TURNSTILE_SITE_KEY=0x...
   TURNSTILE_SECRET_KEY=0x...
   ```

The sign-up, sign-in (password and magic link) and forgot-password forms then load Turnstile.
It runs in the background and shows its widget only when it wants someone to tick it, in the
page's language and theme. The server checks every token with Cloudflare before Better Auth's
captcha plugin lets the request through (`src/lib/auth/captcha/captcha.ts`), on these endpoints:

| Endpoint                  | Form                      |
| ------------------------- | ------------------------- |
| `/sign-up/email`          | Sign up                   |
| `/sign-in/email`          | Sign in with a password   |
| `/sign-in/magic-link`     | "Email me a sign-in link" |
| `/request-password-reset` | Forgot password           |

A request without a token, or with one Cloudflare refuses, gets a translated error asking the
person to try again (`authErrors` messages). The rest of Better Auth's endpoints need a
session, a signed link or a sign-in provider already, so they have no check. The public demo has
none either: it has no sign-up or sign-in forms.

Turnstile's script and frame come from `https://challenges.cloudflare.com`, which the Content
Security Policy allows only while it's on (`src/lib/auth/captcha/csp.ts`).

To try it locally, Cloudflare publishes
[test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) that work on
`localhost` with no account: site key `1x00000000000000000000AA` (a visible widget) or
`1x00000000000000000000BB` (invisible), with secret `1x0000000000000000000000000000000AA` (always
passes) or `2x0000000000000000000000000000000AA` (always fails). The e2e tests use them
(`e2e/captcha.spec.ts`), on two extra servers the Playwright config starts. They check nothing,
so the doctor warns when production uses one.

### Adding another provider

Better Auth's captcha plugin also supports hCaptcha, Google reCAPTCHA and CaptchaFox. To add one:

1. Add its name to `CAPTCHA_PROVIDER` in `src/lib/env/schema.ts`, with its key variables and
   the check that requires them, and to `.env.example`.
2. In `src/lib/auth/captcha/captcha.ts`, pass its provider name and secret to `captcha()` and its site
   key to the widget.
3. Load its script and render its widget in `useCaptcha()`
   (`src/features/auth/components/captcha.tsx`), keeping the same `fetchOptions()` and `done()`:
   the token goes in the `x-captcha-response` header, a fresh one per request.
4. Add its script and frame origins to `src/lib/auth/captcha/csp.ts`.

## Rate limiting behind a proxy

Better Auth limits auth requests per client IP and reads the IP from the `x-forwarded-for`
header. That's correct behind Vercel, a load balancer or a reverse proxy that sets the header.
If the app is exposed directly to the internet with no proxy in front, clients can fake that
header and get around the limit; put a reverse proxy (or a platform like Vercel) in front.
