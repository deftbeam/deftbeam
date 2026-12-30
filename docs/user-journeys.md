# User journeys

Where each way into the app leads, for each kind of visitor `AGENTS.md` ("User journeys") names:
signed out, signed in without an organization, a member, and an admin or owner. Every page, link
and button is decided for each of them, not only for the one a feature was written for, and the
e2e tests check each way in whose destination depends on who's visiting (`AGENTS.md`, "Quality
gates").

## Where each way in leads

- **"Get started", "Sign in" (home page, header):** signed out → `/sign-up`, `/sign-in`; signed in
  → `/dashboard` (the proxy, before the form). Public pages show everyone the same links.
- **Pricing card of a paid plan:** signed out → `/sign-up`; signed in → `/settings/billing` (owners
  and billing managers buy there).
- **Pricing card of the free plan:** signed out → `/sign-up`; signed in → `/dashboard`.
- **`/sign-in`, `/sign-up` (typed or bookmarked):** signed out → the form; signed in →
  `callbackUrl` (or StartLink's `signedIn`), else `/dashboard`; a session that ended → the
  sign-in form (`?session=ended`), also after a password reset, which ends them all (`?reset=success`).
- **A signed-in page (`SIGNED_IN_ROUTES`):** signed out → `/sign-in?callbackUrl=...` (proxy); signed
  in → the page; without an organization, `/organizations/new`.
- **A sign-in link from an email that expired or was used already, an expired confirmation link, a
  provider sign-in that was canceled:** signed out → `/sign-in?error=...`, which says what happened
  and keeps the destination; signed in → the page. A confirmation link used a second time leads to
  the plain form: the address is confirmed already.
- **"Choose a new password" in the email about an added password:** signed out and signed in →
  `/forgot-password`, whose emailed link leads to `/reset-password`, then to the sign-in form.
- **A notification email's link (`/organizations/<id>/open?to=...`):** signed out, or a session that
  ended → sign-in, then back to it; signed in → the page, in that organization; working in another one → asked to switch
  first; not a member → told so, without its name.
- **Invitation link:** signed out → sign-in or sign-up, then back to it; signed in → the invitation.
- **"Blog" (header, footer), a post's address:** signed out → `/blog`, the post; signed in → the
  same.
- **"Changelog" (footer), "What's new" (app sidebar):** signed out → `/changelog`; signed in → the
  same.
- **A page only admins may open, as a member:** signed out → (sign-in); signed in → 404, and no link
  to it.
- **"Try the live demo" (`DEMO_MODE` only):** signed out → `/demo`, then a new sandbox's dashboard;
  signed in to a live sandbox → `/demo`, then that sandbox's dashboard (no new one is made).
- **Demo inbox, "Open as" on an invitation:** signed out → (sign-in); signed in → signed in as the
  invitee, on the invitation.

In a public demo (`DEMO_MODE`, [docs/demo.md](demo.md)) "Get started" and plan cards lead
signed-out visitors to `/demo`, and `/sign-in` and `/sign-up` offer a sandbox instead of their
forms.

## Adding a way in

A new way in (a page linked from outside, an email link, a button on a public page) gets an entry
in the list above in the same change, saying where it leads for each visitor.
