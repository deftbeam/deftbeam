# Organizations and roles

Every product feature belongs to an **organization** (a team or workspace). A person can belong
to several and switches between them in the header. Organizations come from Better Auth's
organization plugin, configured in `src/lib/auth/server.ts`.

## Roles

| Role   | Can                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------- |
| Owner  | Everything, including deleting the organization and creating other owners                                           |
| Admin  | Rename the organization, invite people, change roles, remove members, manage billing. Can't change or remove owners |
| Member | Use the product; view the organization's settings                                                                   |

### Permissions

Each role is a set of permissions, defined once in `src/lib/auth/permissions.ts`. Code checks a
permission, never a role's name, so changing what a role may do, or adding a role, is one edit
there:

| Permission                                     | Owner | Admin | Member |
| ---------------------------------------------- | :---: | :---: | :----: |
| `organization: delete`; `owners: manage`       |   ✓   |       |        |
| `data: export` (the whole organization)        |   ✓   |       |        |
| `organization: update`                         |   ✓   |   ✓   |        |
| `member: create, update, delete`; `invitation` |   ✓   |   ✓   |        |
| `billing: view, manage`                        |   ✓   |   ✓   |        |
| `records: create, update-own`                  |   ✓   |   ✓   |   ✓    |
| `records: manage-any` (anyone's records)       |   ✓   |   ✓   |        |

- **Actions and routes** check with `requirePermission({ billing: ["manage"] })` from
  `src/lib/auth/organization.ts` (it redirects), or `hasPermission(member.role, ...)` when they
  return an error instead.
- **Pages** use `hasPermission()` to show or hide controls; hiding a button is never the
  security check, the action checks too.
- **Better Auth** enforces the same definition on its own endpoints (invite, remove, change role,
  ...): it's passed to its organization plugin.
- **A feature's records** use the `records` statement, as Projects does; a feature with needs of
  its own adds a statement. `src/lib/auth/permissions.test.ts` holds the whole table, so a change
  to a role's rights shows up there.

`requireOrgRole()` and `to: { minimumRole }` in notifications still work, for projects built on
an earlier version, but nothing in the kit uses them anymore.

An organization can have several owners. The last owner can't leave; they make someone else an
owner first, or delete the organization.

## Invitations

Admins and owners invite people by email from Settings > Members. The invitation:

- expires after 7 days;
- can only be accepted by a signed-in account with the invited email address, once confirmed;
- counts toward the plan's member limit while pending (the limit is checked when sending and
  again when accepting).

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
   use `organization.id` from `requireOrg()`.
2. **Filter every read and every write**, including updates and deletes by ID:
   `where(and(eq(table.id, id), eq(table.organizationId, organization.id)))`.
3. **Another organization's record is "not found"** (404), never "forbidden", so responses don't
   reveal that it exists.
4. Every organization-owned table has an `organizationId` column with `onDelete: "cascade"`, so
   deleting an organization removes its data.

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

## Edge cases already handled

- **No active organization** (first sign-in, or after leaving or deleting the last one):
  `requireOrg()` redirects to `/organizations/new`, which offers to create one or open an
  existing one.
- **Removed from the active organization**: the next request redirects the same way instead of
  failing.
- **Deleting an organization with a renewing subscription** is refused until the subscription
  is canceled, so it can't keep charging.
- **Deleting an account that is the only owner of an organization** is refused, so no
  organization is left without an owner.
- **New sessions** start in the organization the person joined most recently.
