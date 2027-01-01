import type { Page } from "@playwright/test";
import postgres from "postgres";

import { expect, newPerson, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, addMembers, invite } from "./support/team";

// Our rules on roles run in front of Better Auth's endpoints and read the request themselves
// (src/lib/auth/internal/member-rules.ts), so they must judge the organization and the member
// Better Auth then acts on, however the request names them. Ada is an admin of one organization and
// owns another: what she may do in her own must never decide what she does in the first.
// Which endpoints there are to guard is src/lib/auth/__tests__/endpoints.ts.

// Our rule's own words: Better Auth, and the plan's member limit, answer 403 too.
const ROLE_RULE = {
  status: 403,
  body: { message: expect.stringContaining("You can't give this role") },
};

type Named = { id: string; slug: string };

/** The organization's members and open invitations as the database has them. */
async function team(organizationId: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const members = await sql<{ id: string; email: string; role: string }[]>`
      select member.id, "user".email, member.role
      from member join "user" on "user".id = member.user_id
      where member.organization_id = ${organizationId} order by member.id`;
    const invitations = await sql<{ email: string; role: string }[]>`
      select email, role from invitation
      where organization_id = ${organizationId} and status = 'pending' order by email`;
    return { members: [...members], invitations: [...invitations] };
  } finally {
    await sql.end();
  }
}

/** Calls an organization endpoint as the page's person; the answer's status and body. */
async function call(page: Page, path: string, data: object, query = "") {
  const response = await page.request.post(`/api/auth/organization/${path}${query}`, {
    headers: { origin: new URL(page.url()).origin },
    data,
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

/** Ways to name the active organization, or to look as if naming the other one. */
function namings(active: Named, other: Named): [string, object, string?][] {
  return [
    ["no organization", {}],
    ["an empty ID", { organizationId: "" }],
    ["its ID", { organizationId: active.id }],
    ["the other's slug, which is ignored", { organizationSlug: other.slug }],
    ["an empty ID and the other's slug", { organizationId: "", organizationSlug: other.slug }],
    ["the other's ID in the address, which is ignored", {}, `?organizationId=${other.id}`],
    [
      "its ID, and the other's in the address",
      { organizationId: active.id },
      `?organizationId=${other.id}`,
    ],
  ];
}

test("the role rules judge the organization and member Better Auth acts on", async ({
  page,
  browser,
}) => {
  const name = `Parity Co ${Date.now()}`;
  await signUpWithOrganization(page, { name: "Olive Owner", email: uniqueEmail("owner") }, name);
  const ada = { name: "Ada Admin", email: uniqueEmail("parity-admin") };
  await invite(page, ada.email, "Admin");
  const adminPage = await newPerson(browser);
  await acceptAsNewUser(adminPage, ada, name);

  // A billing manager, whom an admin may neither make, change nor remove.
  const prefix = `parity-${Date.now()}`;
  await addMembers(name, 1, prefix);
  const billing = `${prefix}-01@example.com`;
  const listed = await adminPage.request.get("/api/auth/organization/list");
  const [first] = (await listed.json()) as Named[];
  const idOf = async (email: string) =>
    (await team(first!.id)).members.find((member) => member.email === email)!.id;
  const [billingId, adaId] = [await idOf(billing), await idOf(ada.email)];
  expect(await call(page, "update-member-role", { memberId: billingId, role: "billing" })).toEqual(
    expect.objectContaining({ status: 200 }),
  );

  const own = await call(adminPage, "create", {
    name: "Ada's Own Co",
    slug: `parity-own-${crypto.randomUUID()}`,
    keepCurrentActiveOrganization: true,
  });
  const second = own.body as Named;
  const before = await team(first!.id);
  let sent = 0;
  const someone = () => `${prefix}-invited-${++sent}@example.com`;

  const attempts = (naming: object): [string, string, object][] => [
    [
      "invites a billing manager",
      "invite-member",
      { email: someone(), role: "billing", ...naming },
    ],
    [
      "takes billing",
      "update-member-role",
      { memberId: adaId, role: ["admin", "billing"], ...naming },
    ],
    [
      "demotes the billing manager",
      "update-member-role",
      { memberId: billingId, role: "member", ...naming },
    ],
    ["removes the billing manager", "remove-member", { memberIdOrEmail: billingId, ...naming }],
  ];

  for (const [how, naming, query] of namings(first!, second)) {
    for (const [what, path, data] of attempts(naming)) {
      await test.step(`${what}, naming ${how}`, async () => {
        expect.soft(await call(adminPage, path, data, query)).toMatchObject(ROLE_RULE);
      });
    }
  }
  // The same role, and the same member, written the other ways Better Auth takes them.
  for (const role of [
    ["billing"],
    ["member,billing"],
    "member,billing",
    " billing ",
    ["member", "billing"],
  ]) {
    await test.step(`gives the role ${JSON.stringify(role)}`, async () => {
      const invited = await call(adminPage, "invite-member", { email: someone(), role });
      expect.soft(invited).toMatchObject(ROLE_RULE);
      const changed = await call(adminPage, "update-member-role", { memberId: adaId, role });
      expect.soft(changed).toMatchObject(ROLE_RULE);
    });
  }
  for (const memberIdOrEmail of [billing, billing.toUpperCase()]) {
    await test.step(`removes ${memberIdOrEmail}`, async () => {
      const removed = await call(adminPage, "remove-member", { memberIdOrEmail });
      expect.soft(removed).toMatchObject(ROLE_RULE);
    });
  }

  // Her own organization, named by its ID, is judged by her role there, whatever the address says.
  for (const query of ["", `?organizationId=${first!.id}`]) {
    const email = someone();
    const allowed = await call(
      adminPage,
      "invite-member",
      { email, role: "billing", organizationId: second.id },
      query,
    );
    expect(allowed.status).toBe(200);
    expect((await team(second.id)).invitations).toContainEqual({ email, role: "billing" });
  }

  // With her own organization open, naming the first one is still judged by her role in the first.
  expect((await call(adminPage, "set-active", { organizationId: second.id })).status).toBe(200);
  for (const [what, path, data] of attempts({ organizationId: first!.id })) {
    await test.step(`${what}, from her own organization`, async () => {
      for (const query of ["", `?organizationId=${second.id}`]) {
        expect.soft(await call(adminPage, path, data, query)).toMatchObject(ROLE_RULE);
      }
    });
  }

  expect(await team(first!.id)).toEqual(before);
});
