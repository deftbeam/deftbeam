# Organizations and roles

Every product feature belongs to an **organization** (a team or workspace). A person can belong
to several and switches between them in the header. Organizations come from Better Auth's
organization plugin, configured in `src/lib/auth/server.ts`.

## Roles

| Role            | Can                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| Owner           | Everything, including deleting the organization, creating other owners and exporting all its data        |
| Admin           | Run the team: rename the organization, invite people, change roles, remove members; see billing, not pay |
| Billing manager | Buy, change and cancel the plan; nothing else                                                            |
| Member          | Use the product: create records, change their own                                                        |
| Viewer          | See what the organization's pages show; change nothing. **Takes no seat**                                |

Everyone sees the organization's settings pages; the controls show for those allowed to use them.
An admin can also be a billing manager: an owner ticks "Can manage billing" next to them in
Settings > Members, which gives them both roles (`"admin,billing"`).

**Who gives which role:** nobody gives a role, or changes or removes someone, whose rights they
don't all have (`coversRole()`). So admins give admin, member and viewer, and can't touch owners
or billing managers; owners give every role. Better Auth checks that the caller may manage
members at all; `src/lib/auth/internal/member-rules.ts` adds this rule on its endpoints, which the
interface's `assignableRoles()` and `canManageMember()` follow.

**Seats:** viewers count toward no member limit and no per-member price (`takesSeat()`), so
they can be invited past the plan's limit. Making a viewer anything else checks the limit first,
like an invitation (`docs/billing.md`, "Seats").

### Permissions

Each role is a set of permissions, defined once in `src/lib/auth/permissions.ts`. Code checks a
permission, never a role's name, so changing what a role may do, or adding a role, is one edit
there:

| Permission                                     | Owner | Admin | Billing manager | Member | Viewer |
| ---------------------------------------------- | :---: | :---: | :-------------: | :----: | :----: |
| `organization: delete`; `owners: manage`       |   ✓   |       |                 |        |        |
| `data: export` (the whole organization)        |   ✓   |       |                 |        |        |
| `organization: update`                         |   ✓   |   ✓   |                 |        |        |
| `member: create, update, delete`; `invitation` |   ✓   |   ✓   |                 |        |        |
| `billing: manage`                              |   ✓   |       |        ✓        |        |        |
| `billing: view`                                |   ✓   |   ✓   |        ✓        |        |        |
| `records: create, update-own`                  |   ✓   |   ✓   |                 |   ✓    |        |
| `records: manage-any` (anyone's records)       |   ✓   |   ✓   |                 |        |        |

- **Actions and routes** check with `requirePermission({ billing: ["manage"] })` from
  `src/lib/auth/organization.ts` (it redirects), or `hasPermission(member, ...)` when they
  return an error instead. Pass the member from `requireOrg()`, not its role: it also carries
  what's withheld from the person in this request, whatever their role (below). Checks about
  someone else (a notification's recipients, a role being given) pass that person's role.
- **Withheld permissions:** an auth extension can withhold permissions for a request with
  `withheldPermissions` (`src/lib/auth/extension.ts`), such as while someone acts on the
  person's behalf; `requireOrg()` merges them onto the member, so every check above refuses
  them, and the data exports refuse while `data: export` is withheld. None by default.
- **Pages** use `hasPermission()` to show or hide controls; hiding a button is never the
  security check, the action checks too.
- **Better Auth** enforces the same definition on its own endpoints (invite, remove, change role,
  ...): it's passed to its organization plugin.
- **A feature's records** use the `records` statement, as Projects does; a feature with needs of
  its own adds a statement. `src/lib/auth/__tests__/permissions.test.ts` holds the whole table, so a
  change to a role's rights shows up there.

**Roles an organization defines for itself** (custom roles) plug in without changing the checks:
a feature lists a loader in `organizationRoleSources` (`src/lib/auth/organization-roles.ts`),
which `requireOrg()`, the member rules and notifications call before checking, and turns on
Better Auth's dynamic access control through an auth extension's `organization` options
(`src/lib/auth/extension.ts`). `hasPermission()` and `coversRole()` then know those roles by
name, the members page offers them and shows their labels, and an unknown role still allows
nothing. Their names must be unique across organizations. A fresh copy has none.

`requireOrgRole()` and `to: { minimumRole }` in notifications still work, for projects built on
an earlier version, but nothing in the kit uses them anymore.

An organization can have several owners. The last owner can't leave; they make someone else an
owner first, or delete the organization.

## Deleting an organization

An owner deletes it in Settings > Organization, typing its name. It isn't deleted then: its
deletion is scheduled 30 days ahead (`DELETION_GRACE_DAYS`, `features/organizations/deletion.ts`),
every owner is told (an essential notification, by email too), and until then the organization
works as before with a banner on every page giving the date. Any owner can cancel it in the same
place. On the day, the daily cleanup job deletes it with everything it owns
(`removeDueOrganizations()` in `lib/jobs/cleanup.ts`); if it subscribed again meanwhile, the
deletion is called off instead. The job looks at each organization again, under its lock, just
before deleting it, so one an owner has just called off stays. Better Auth's own delete endpoint
is closed, so the 30 days can't be skipped.

The job deletes the organization's row, and the database cascades to everything it owns; Better
Auth's delete hooks don't run there. A feature that keeps data outside the database for an
organization (stored files, records at another service) deletes it in a function added to
`organizationCleanups` (`lib/jobs/organization-cleanup.ts`), which the job calls first, inside the
deletion's transaction: it uses the `db` it's given.

For data deleted by mistake inside an organization, or the database lost, see backups in
[deployment.md](deployment.md#backups).

## Invitations

Admins and owners invite people by email from Settings > Members, whose **Pending invitations** tab
lists the ones that can still be accepted. The invitation:

- expires after 7 days;
- can only be accepted by a signed-in account with the invited email address, once confirmed;
- counts toward the plan's member limit while pending, unless it's for a viewer (the limit is checked when sending and
  again when accepting).
- is shown back before it goes: the form asks "the invitation goes to <address>, as <role>" with
  **Yes, send it** and **Change**, since an email can't be unsent and a typo invites a stranger;
- is capped: an organization sends at most 50 invitations in 24 hours, and one address gets at
  most 3 of them (canceled ones count, their email went out). The numbers are
  `INVITATIONS_PER_DAY` in `src/lib/auth/invitation-limits.ts`, checked in
  `beforeCreateInvitation`. Better Auth's `resend` option is refused, because it mails a pending
  invitation again without that check: to send one again, cancel it and invite again.

An invitation stands only while whoever sent it could still send it: once they're removed, or given a
role that can't invite or doesn't cover the one offered, accepting is refused. When they delete their account, an owner takes over the ones
that still stand (`handOverInvitations()` in `src/lib/auth/internal/member-rules.ts`), and the
invitation's page names that owner.

A new person can follow the email link, sign up, confirm their email and land back on the
invitation.

## The tenant boundary (read this before adding features)

`requireOrg()` in `src/lib/auth/organization.ts` returns the signed-in user, their **active
organization** and their membership. Every query on organization-owned data filters by the
organization ID it returns:

```ts
const { organization } = await requireOrg();
db.select().from(projects).where(eq(projects.organizationId, organization.id));
```

Rules:

1. **Never take an organization ID from the browser** (form field, URL, request body). Always
   use `organization.id` from `requireOrg()`. The one a page showed is only compared with it
   ("Several tabs" below).
2. **Filter every read and every write**, including updates and deletes by ID:
   `where(and(eq(table.id, id), eq(table.organizationId, organization.id)))`.
3. **Another organization's record is "not found"** (404), never "forbidden", so responses don't
   reveal that it exists.
4. Every organization-owned table has an `organizationId` column with `onDelete: "cascade"`, so
   deleting an organization removes its data. A table that must keep its rows instead
   (`onDelete: "set null"`, such as a record of a payment) leaves them with no organization, so
   nobody in it can reach them any more. Decide what that strands: if it's something the
   organization paid for or still uses, refuse the deletion in `beforeDeleteOrganization` until
   it's moved or ended, as the subscription check does, and add an e2e test that tries. List
   such a table in `src/lib/db/organization-deletion.ts`, with why it keeps its rows and what
   guards the deletion: its test fails for any table that points at `organization` without
   `cascade`, or holds an `organizationId` with no foreign key, and isn't listed.

`src/features/projects` follows all four rules, and `e2e/projects.spec.ts` tests them by opening
one organization's project URL while another organization is active.

## Recording what happens

After a change is saved, actions call `recordEvent()` from `src/lib/events/server.ts` with the
organization, the person who did it and what changed:

```ts
await recordEvent({
  type: "project.created",
  organizationId: organization.id,
  actorId: user.id,
  target: { type: "project", id: created.id },
  data: { name: data.name },
});
```

Members invited, joining, leaving, removed or given another role, and organization renames are
recorded for you in the after-hook of `src/lib/auth/server.ts`; checkout and subscription changes
in the billing action and webhook. Each event goes to the listeners in
`src/lib/events/listeners.ts`, with the request's IP address and the time. There are none by
default, so recording costs nothing until you add one: an activity log that writes events to a
table, or a sender of outgoing webhooks. A listener that fails is logged and never breaks the
action. New event types go in `src/lib/events/types.ts`.

An event can also say who did it on the actor's behalf (`onBehalf`: in what capacity, who),
so an organization can tell a change its member made from one made for them. Features that let one
person act as another add a source to `onBehalfSources` in the same file, which `recordEvent()`
asks for every event recorded during a request; there are none by default. The person's
notifications stay unread meanwhile ([notifications.md](notifications.md)).

## Several tabs

The active organization belongs to the session, which all tabs of a browser share. After a switch in
one tab, another still shows the organization it was opened on, and `requireOrg()` answers with the
new one. So an action that works on "the active organization" also checks what the page showed:

- **A form** contains `<ShownOrganizationField />`
  (`src/features/organizations/components/shown-organization-field.tsx`), and its action refuses when
  `isStaleTab(organization, formData.get(SHOWN_ORGANIZATION_FIELD))`, with the message
  `authServer.switchedElsewhere`.
- **A redirect after a refusal** comes after `refresh()` (`startCheckout`): alone it keeps the layout, so
  the tab stays on the old organization and every next try is refused too.
- **A button that calls an action**, with no form (delete the organization), passes it
  `useShownOrganization()` (same file as the field).
- **The check comes before the permission**, so someone with fewer rights in the organization switched
  to gets the same message, not a trip to the dashboard.
- **An action on one record** (edit or delete a project) needs neither: a record of the organization the
  tab was opened on isn't in the active one, so it's not found. After following a link, the page lists
  the active organization's records, and the action is on the one the person picked there.
- **Better Auth's endpoints** need nothing per form: the auth client sends the shown organization in
  a header, and `checkShownOrganization()` (`src/lib/auth/internal/member-rules.ts`) compares it before
  a rename, an invitation, a role change, a removal or leaving.
- **A link that acts** (`PortalLink`, `OrganizationExportLink`) carries `?organization=`, which its route
  compares.

`<ShownOrganizationField />` takes the ID from the signed-in layout, whose header names the organization; never pass the page's own `organization.id`:
following a link in such a tab loads the active organization's page under the old header. It's only
ever compared, never used to read or write. `src/__tests__/server-actions.test.ts` fails for an
action that doesn't check.

## Edge cases already handled

- **No active organization** (first sign-in, or after leaving or deleting the last one):
  `requireOrg()` redirects to `/organizations/new`, which offers to create one or open an
  existing one.
- **Removed from the active organization**: the next request redirects the same way instead of
  failing.
- **Deleting an organization with a renewing subscription** is refused until the subscription
  is canceled, so it can't keep charging; one that subscribes during its 30 days is kept.
- **Deleting an account that is the only owner of an organization** is refused, so no
  organization is left without an owner, unless that organization's deletion is scheduled.
- **An email about another organization** than the active one: its link asks before switching, then
  opens the page there (`organizationHref()`). Someone who isn't in it anymore is told so.
- **New sessions** start in the organization the person joined most recently.
