// Volume data for local development, added by `pnpm db:seed` (and so `pnpm dev:setup`) unless
// it's run with `--minimal`. Three seed accounts make the lists look nothing like production;
// this gives every list page enough rows to page, filter and scroll:
//
//   "Northwind Labs": the demo accounts plus 60 people in every role, 250 projects, 35
//     invitations (some expired) and a few hundred notifications for the demo accounts
//   "Empty Studio": owned by demo@example.com and holding nothing, for empty states
//   6 more organizations demo@example.com belongs to, in different roles
//   220 small customer organizations nobody you sign in as belongs to: other tenants' rows,
//     which a query that forgets its organization filter would show
//
// Deterministic: names come from fixed lists and a seeded generator, and every row's ID is
// derived from what it is (`seedId`), so a second run inserts nothing new (`on conflict do
// nothing`) and a run after deleting rows puts back only what's missing. Only times depend on the
// day it first ran.
//
// A feature adds its own volume data with a file in scripts/seed-volume/ whose default export is
// `async (tx, context) => void`; it's run after the rows above, with the context `seedVolume()`
// returns. Each file checks that its tables exist, so removing a feature never breaks seeding.
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const VOLUME_ORGANIZATION = "Northwind Labs";
export const EMPTY_ORGANIZATION = "Empty Studio";
/** Generated people's addresses: never a real mailbox (RFC 2606). */
export const VOLUME_EMAIL_DOMAIN = "volume.example.com";

const COUNTS = {
  people: 300,
  volumeMembers: 60,
  volumeProjects: 250,
  volumeInvitations: 35,
  expiredInvitations: 10,
  sideOrganizations: 6,
  customerOrganizations: 220,
  notificationsForDemo: 150,
  notificationsPerRoleAccount: 40,
};

/** How the 60 extra people in the volume organization are split, as in a real team. */
const VOLUME_ROLES = [
  ["owner", 1],
  ["admin", 6],
  ["billing", 4],
  ["member", 37],
  ["viewer", 12],
];

const FIRST_NAMES = [
  "Ada",
  "Alan",
  "Amara",
  "Ana",
  "Arjun",
  "Beatriz",
  "Ben",
  "Carlos",
  "Chen",
  "Chloe",
  "Daniel",
  "Dmitri",
  "Elena",
  "Emeka",
  "Fatima",
  "Felix",
  "Grace",
  "Hana",
  "Hiro",
  "Ines",
  "Ivan",
  "Jonas",
  "Julia",
  "Kai",
  "Kemal",
  "Lars",
  "Leila",
  "Liam",
  "Lucia",
  "Mai",
  "Marta",
  "Mateo",
  "Mei",
  "Nadia",
  "Noah",
  "Olga",
  "Omar",
  "Priya",
  "Rafael",
  "Rosa",
  "Sana",
  "Sofia",
  "Tariq",
  "Theo",
  "Uma",
  "Victor",
  "Wei",
  "Yara",
  "Yusuf",
  "Zoe",
];
const LAST_NAMES = [
  "Abara",
  "Andersson",
  "Bauer",
  "Bianchi",
  "Costa",
  "Dubois",
  "Eriksen",
  "Fernandes",
  "Garcia",
  "Haddad",
  "Ivanova",
  "Jensen",
  "Kato",
  "Kowalski",
  "Li",
  "Lindqvist",
  "Martin",
  "Moreau",
  "Nakamura",
  "Novak",
  "Okafor",
  "Olsen",
  "Park",
  "Petrov",
  "Quinn",
  "Rahman",
  "Rossi",
  "Santos",
  "Schmidt",
  "Silva",
  "Singh",
  "Tanaka",
  "Tran",
  "Usman",
  "Varga",
  "Wang",
  "Weber",
  "Xu",
  "Yamamoto",
  "Zhang",
];
/** A long name, so truncation shows wherever names are listed. */
const LONG_NAME = "Maximiliana Alexandra Konstantinopoulou-Vandenberghe";

const PROJECT_ADJECTIVES = [
  "Quarterly",
  "Customer",
  "Internal",
  "Mobile",
  "Partner",
  "Annual",
  "Legacy",
  "Realtime",
  "Regional",
  "Self-serve",
  "Enterprise",
  "Onboarding",
  "Billing",
  "Data",
  "Security",
  "Growth",
];
const PROJECT_NOUNS = [
  "dashboard",
  "migration",
  "redesign",
  "audit",
  "launch",
  "portal",
  "pipeline",
  "report",
  "integration",
  "rollout",
  "cleanup",
  "experiment",
  "roadmap",
  "API",
  "survey",
  "campaign",
];
const PROJECT_DESCRIPTIONS = [
  "Scope agreed with the stakeholders; waiting on design review.",
  "Tracks the work for this quarter. Owners update it every Friday.",
  "Kick-off next week.",
  "Blocked on access to the vendor's sandbox.",
  "Follow-up from the last retrospective.",
  "Carried over from the previous planning cycle, with a smaller scope and a new owner who " +
    "joined in the spring. The original brief, the meeting notes and every decision since are " +
    "linked from the team wiki, so read those before changing the plan described here.",
];
/** Names in other scripts and odd shapes, which sorting, search and layout must handle. */
const SPECIAL_PROJECT_NAMES = [
  "数据看板 2.0",
  "季度报告",
  "Ünïcödé façade",
  "A",
  "Project with a very long name that keeps going well past what any list column can show",
  '<b>not bold</b> & "quoted"',
];

const DAY = 24 * 60 * 60 * 1000;

/** A stable UUID-shaped ID for a seeded row, from what the row is (`"project:northwind:17"`). */
export function seedId(key) {
  const hex = createHash("sha256").update(`deftbeam-seed:${key}`).digest("hex");
  // Version 4 and variant bits, so the ID looks like the app's own `crypto.randomUUID()`.
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** A small seeded random number generator (mulberry32): the same sequence for the same seed. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Everything the volume seed inserts, as plain rows, without touching the database. `accounts`
 * are the demo accounts' user IDs by role (owner, admin, billing, member, viewer), `now` the time
 * the data is placed around. Pure, so tests can check the shape and that it never changes.
 */
export function buildVolumePlan({ accounts, now }) {
  const random = seededRandom(20261128);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const between = (low, high) => low + Math.floor(random() * (high - low + 1));
  const ago = (maxDays) => new Date(now.getTime() - Math.floor(random() * maxDays * DAY));

  const people = [];
  for (let index = 1; index <= COUNTS.people; index++) {
    const first = FIRST_NAMES[(index * 7) % FIRST_NAMES.length];
    const last = LAST_NAMES[(index * 11) % LAST_NAMES.length];
    const number = String(index).padStart(3, "0");
    people.push({
      id: seedId(`user:${index}`),
      name: index === 13 ? LONG_NAME : `${first} ${last}`,
      email: `${first}.${last}.${number}@${VOLUME_EMAIL_DOMAIN}`.toLowerCase(),
      // A few never confirmed their address, and some read the app in Chinese.
      emailVerified: index % 10 !== 0,
      locale: index % 6 === 0 ? "zh" : null,
      createdAt: ago(720),
    });
  }

  const organizations = [];
  const members = [];
  const projects = [];
  const invitations = [];
  const notifications = [];
  const addMember = (organizationId, userId, role, createdAt) =>
    members.push({
      id: seedId(`member:${organizationId}:${userId}`),
      organizationId,
      userId,
      role,
      createdAt,
    });
  const addProjects = (organization, count, creators, maxDays) => {
    for (let index = 1; index <= count; index++) {
      const special = organization.key === "northwind" && index <= SPECIAL_PROJECT_NAMES.length;
      const createdAt = ago(maxDays);
      projects.push({
        id: seedId(`project:${organization.key}:${index}`),
        organizationId: organization.id,
        name: special
          ? SPECIAL_PROJECT_NAMES[index - 1]
          : `${pick(PROJECT_ADJECTIVES)} ${pick(PROJECT_NOUNS)} ${index}`,
        // About a third have no description, as in real lists.
        description: random() < 0.33 ? null : pick(PROJECT_DESCRIPTIONS),
        createdById: pick(creators),
        createdAt,
        updatedAt: createdAt,
      });
    }
  };
  const addOrganization = (key, name, createdAt) => {
    const organization = {
      key,
      id: seedId(`organization:${key}`),
      name,
      slug: `seed-${key}`,
      createdAt,
    };
    organizations.push(organization);
    return organization;
  };

  // The volume organization: the demo accounts in their roles, then 60 more people.
  const northwind = addOrganization(
    "northwind",
    VOLUME_ORGANIZATION,
    new Date(now.getTime() - 730 * DAY),
  );
  for (const [role, userId] of Object.entries(accounts))
    addMember(northwind.id, userId, role, northwind.createdAt);
  let next = 0;
  const creators = [accounts.owner, accounts.admin, accounts.member];
  for (const [role, count] of VOLUME_ROLES) {
    for (let index = 0; index < count; index++) {
      const person = people[next++];
      addMember(northwind.id, person.id, role, ago(700));
      if (role !== "viewer" && role !== "billing") creators.push(person.id);
    }
  }
  const northwindPeople = people.slice(0, COUNTS.volumeMembers);
  addProjects(northwind, COUNTS.volumeProjects, creators, 540);

  const inviteRoles = ["member", "member", "member", "viewer", "admin", "billing"];
  for (let index = 1; index <= COUNTS.volumeInvitations; index++) {
    const expired = index <= COUNTS.expiredInvitations;
    const createdAt = expired ? ago(120) : new Date(now.getTime() - between(0, 6) * DAY);
    invitations.push({
      id: seedId(`invitation:northwind:${index}`),
      organizationId: northwind.id,
      email: `invitee.${String(index).padStart(3, "0")}@${VOLUME_EMAIL_DOMAIN}`,
      role: pick(inviteRoles),
      status: "pending",
      // Better Auth's invitations last 48 hours; expired ones stay pending until someone acts.
      expiresAt: expired
        ? new Date(createdAt.getTime() + 2 * DAY)
        : new Date(now.getTime() + between(1, 47) * 60 * 60 * 1000),
      createdAt,
      inviterId: pick([accounts.owner, accounts.admin]),
    });
  }

  // Notifications for the demo accounts, a third of them unread.
  const types = [
    "invitationAccepted",
    "invitationAccepted",
    "memberRemoved",
    "organizationExported",
  ];
  const notify = (userId, count) => {
    for (let index = 1; index <= count; index++) {
      const createdAt = ago(90);
      notifications.push({
        id: seedId(`notification:northwind:${userId}:${index}`),
        userId,
        organizationId: northwind.id,
        type: pick(types),
        data: { name: pick(northwindPeople).name, organization: VOLUME_ORGANIZATION },
        readAt: index % 3 === 0 ? null : createdAt,
        createdAt,
      });
    }
  };
  notify(accounts.owner, COUNTS.notificationsForDemo);
  for (const role of ["admin", "billing", "member", "viewer"])
    notify(accounts[role], COUNTS.notificationsPerRoleAccount);

  // An organization with nothing in it, and a few more the demo user switches between.
  const empty = addOrganization("empty", EMPTY_ORGANIZATION, ago(30));
  addMember(empty.id, accounts.owner, "owner", empty.createdAt);
  const sideRoles = ["owner", "admin", "member", "viewer", "billing", "member"];
  for (let index = 1; index <= COUNTS.sideOrganizations; index++) {
    const organization = addOrganization(
      `side-${index}`,
      `${pick(LAST_NAMES)} ${pick(["Studio", "Group", "Partners", "Labs"])} ${index}`,
      ago(400),
    );
    addMember(organization.id, accounts.owner, sideRoles[index - 1], organization.createdAt);
    const team = people.slice(
      COUNTS.volumeMembers + index * 5,
      COUNTS.volumeMembers + index * 5 + between(2, 5),
    );
    // When the demo user isn't the owner, the first teammate is.
    team.forEach((person, position) =>
      addMember(
        organization.id,
        person.id,
        position === 0 && sideRoles[index - 1] !== "owner" ? "owner" : "member",
        ago(300),
      ),
    );
    addProjects(
      organization,
      between(0, 12),
      [accounts.owner, ...team.map((person) => person.id)],
      300,
    );
  }

  // Other tenants: each owned by one generated person, with a teammate or three and a few projects.
  const customers = people.slice(COUNTS.volumeMembers + 40);
  for (let index = 1; index <= COUNTS.customerOrganizations; index++) {
    const owner = customers[(index - 1) % customers.length];
    const organization = addOrganization(
      `customer-${index}`,
      `${pick(LAST_NAMES)} ${pick(PROJECT_NOUNS)} co ${index}`,
      ago(600),
    );
    addMember(organization.id, owner.id, "owner", organization.createdAt);
    const teammates = new Set();
    for (let count = between(0, 3); teammates.size < count;) {
      const candidate = pick(customers);
      if (candidate.id !== owner.id) teammates.add(candidate);
    }
    for (const person of teammates)
      addMember(organization.id, person.id, pick(["admin", "member", "viewer"]), ago(500));
    addProjects(organization, between(0, 3), [owner.id], 500);
  }

  return { people, organizations, members, projects, invitations, notifications };
}

/** Inserts rows in batches, skipping any already there; `columns` maps column names to fields. */
export async function insertRows(tx, table, rows, columns) {
  const names = Object.keys(columns);
  // Well under PostgreSQL's 65,535 parameters per statement.
  const size = Math.max(1, Math.floor(10_000 / names.length));
  for (let start = 0; start < rows.length; start += size) {
    const batch = rows
      .slice(start, start + size)
      .map((row) => Object.fromEntries(names.map((name) => [name, row[columns[name]]])));
    await tx`insert into ${tx(table)} ${tx(batch, names)} on conflict do nothing`;
  }
}

/**
 * Adds the volume data, then every feature's file in scripts/seed-volume/. `accounts` are the
 * demo accounts' user IDs by role; `passwordHash` their password's hash, which the generated
 * people get too, so any of them can sign in.
 */
export async function seedVolume(tx, { accounts, passwordHash, now = new Date() }) {
  const plan = buildVolumePlan({ accounts, now });

  await insertRows(tx, "user", plan.people, {
    id: "id",
    name: "name",
    email: "email",
    email_verified: "emailVerified",
    locale: "locale",
    created_at: "createdAt",
    updated_at: "createdAt",
  });
  // Someone may have signed up with one of these addresses: use whoever holds it.
  const holders =
    await tx`select id, email from "user" where email like ${`%@${VOLUME_EMAIL_DOMAIN}`}`;
  const idByEmail = new Map(holders.map((row) => [row.email, row.id]));
  const actualId = new Map(
    plan.people.map((person) => [person.id, idByEmail.get(person.email) ?? person.id]),
  );
  const remap = (id) => actualId.get(id) ?? id;
  // Only the people this seed created get a password; an existing account keeps its own.
  const created = plan.people.filter((person) => actualId.get(person.id) === person.id);
  const accountRows = created.map((person) => ({
    id: seedId(`account:${person.id}`),
    userId: remap(person.id),
    providerId: "credential",
    password: passwordHash,
    createdAt: person.createdAt,
  }));
  await insertRows(tx, "account", accountRows, {
    id: "id",
    account_id: "userId",
    provider_id: "providerId",
    user_id: "userId",
    password: "password",
    created_at: "createdAt",
    updated_at: "createdAt",
  });

  await insertRows(tx, "organization", plan.organizations, {
    id: "id",
    name: "name",
    slug: "slug",
    created_at: "createdAt",
  });
  await insertRows(
    tx,
    "member",
    plan.members.map((row) => ({ ...row, userId: remap(row.userId) })),
    {
      id: "id",
      organization_id: "organizationId",
      user_id: "userId",
      role: "role",
      created_at: "createdAt",
    },
  );
  await insertRows(
    tx,
    "project",
    plan.projects.map((row) => ({ ...row, createdById: remap(row.createdById) })),
    {
      id: "id",
      organization_id: "organizationId",
      name: "name",
      description: "description",
      created_by_id: "createdById",
      created_at: "createdAt",
      updated_at: "updatedAt",
    },
  );
  await insertRows(tx, "invitation", plan.invitations, {
    id: "id",
    organization_id: "organizationId",
    email: "email",
    role: "role",
    status: "status",
    expires_at: "expiresAt",
    created_at: "createdAt",
    inviter_id: "inviterId",
  });
  await insertRows(
    tx,
    "notification",
    plan.notifications.map((row) => ({ ...row, data: tx.json(row.data) })),
    {
      id: "id",
      user_id: "userId",
      organization_id: "organizationId",
      type: "type",
      data: "data",
      read_at: "readAt",
      created_at: "createdAt",
    },
  );

  const context = {
    ...plan,
    accounts,
    passwordHash,
    now,
    seedId,
    insertRows,
    remap,
    random: seededRandom(4242),
  };
  for (const file of featureSeedFiles()) {
    const { default: seedFeature } = await import(pathToFileURL(file).href);
    await seedFeature(tx, context);
  }
  return plan;
}

/** The features' volume files, in name order; none in a fresh copy. */
function featureSeedFiles() {
  const folder = join(import.meta.dirname, "seed-volume");
  try {
    return readdirSync(folder)
      .filter((name) => name.endsWith(".mjs") && !name.includes(".test."))
      .sort()
      .map((name) => join(folder, name));
  } catch {
    return [];
  }
}
