# Authentication

Kitewell uses [Better Auth](https://www.better-auth.com). All of its configuration is in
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
| Account deletion   | In `/account`; refused while you're the only owner of an organization    |
| Rate limiting      | Better Auth's built-in limiter, on in production builds                  |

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
`src/lib/env-schema.ts` and `.env.example`, and its callback URL to the table above. Its button
then follows the same rule: shown only when both variables are set.

## Common changes

- **Allow sign-in before confirming the email**: set `requireEmailVerification: false` in
  `server.ts`. Accepting invitations still requires a confirmed email.
- **Change the password length**: `minPasswordLength` in `server.ts` and `MIN_PASSWORD_LENGTH`
  in `src/features/auth/schemas.ts` (the form's instant check).
- **Add a Better Auth plugin that adds tables or columns**: add it to `authExtensionPlugins`
  in `src/lib/auth/extensions.ts` (its browser half to `client-extensions.ts`) and to
  `scripts/auth-schema.config.mts`, then run `pnpm auth:generate`, `pnpm db:generate` and
  `pnpm db:migrate`. The schema generator can't load `server.ts` itself (it imports
  server-only modules), which is why that second file exists.

## Rate limiting behind a proxy

Better Auth limits auth requests per client IP and reads the IP from the `x-forwarded-for`
header. That's correct behind Vercel, a load balancer or a reverse proxy that sets the header.
If the app is exposed directly to the internet with no proxy in front, clients can fake that
header and get around the limit; put a reverse proxy (or a platform like Vercel) in front.
