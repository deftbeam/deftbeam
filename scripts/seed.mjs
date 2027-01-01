// Adds demo accounts for local development: `pnpm db:seed`. Runs again harmlessly, and adds
// whatever is missing.
//
//   One person per role in "Demo Organization" (with two example projects), all with the
//   password demo-password:
//     demo@example.com (owner), admin@example.com, billing@example.com, member@example.com,
//     viewer@example.com
//
// So everyone working on the app can sign in as each role at once, without inviting anyone.
//
// Then volume data (scripts/seed-volume.mjs): "Northwind Labs" with 65 members and 250
// projects, an empty organization and a few hundred other tenants' rows, so lists page and
// filter as they will in production. `pnpm db:seed --minimal` leaves it out.
// Writes straight to the database (not through the app) so it works before the app has ever
// started. Passwords are hashed with Better Auth's own function, so normal sign-in works.
import { randomUUID } from "node:crypto";

import nextEnv from "@next/env";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

import { remoteHosts } from "./local-database.mjs";
import { seedVolume, VOLUME_EMAIL_DOMAIN, VOLUME_ORGANIZATION } from "./seed-volume.mjs";
import { style } from "./terminal-style.mjs";

nextEnv.loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const unknown = args.filter(
  (arg) => !["--minimal", "--if-missing", "--remote-database"].includes(arg),
);
if (unknown.length > 0) {
  console.error(
    style.fail(
      `✖ Unknown argument: ${unknown.join(" ")}. Usage: pnpm db:seed [--minimal] [--if-missing] [--remote-database]`,
    ),
  );
  process.exit(1);
}
const withVolume = !args.includes("--minimal");

const PASSWORD = "demo-password";
const ORGANIZATION = "Demo Organization";
/** The owner first: it creates the organization. Roles are those in src/lib/auth/permissions.ts. */
const PEOPLE = [
  { name: "Demo User", email: "demo@example.com", role: "owner" },
  { name: "Ada Admin", email: "admin@example.com", role: "admin" },
  { name: "Bill Billing", email: "billing@example.com", role: "billing" },
  { name: "Max Member", email: "member@example.com", role: "member" },
  { name: "Vic Viewer", email: "viewer@example.com", role: "viewer" },
];

const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
if (!["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname)) {
  // A known password on a real deployment would be a back door.
  console.error(
    style.fail(
      "✖ Refusing to seed: NEXT_PUBLIC_APP_URL is not localhost. The demo accounts are for local use only.",
    ),
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error(
    style.fail("✖ DATABASE_URL is not set. Run pnpm dev:setup, or copy .env.example to .env."),
  );
  process.exit(1);
}

let sql;
try {
  sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
} catch (error) {
  if (error.code !== "ERR_INVALID_URL") throw error;
  // Node prints this error with the whole address, password included.
  console.error(
    style.fail(
      "✖ DATABASE_URL isn't a valid address: compare it with the one in .env.example. Special characters\n" +
        "  in the password must be percent-encoded: @ is %40, # is %23, / is %2F.",
    ),
  );
  process.exit(1);
}

// An app on localhost can still be using a shared or production database.
const remote = remoteHosts(sql);
if (remote.length > 0 && !args.includes("--remote-database")) {
  console.error(
    style.fail(
      `✖ Refusing to seed: DATABASE_URL is on ${remote.join(", ")}, not this computer. The demo accounts have a published password.\n` +
        "  If it's a development database of your own: pnpm db:seed --remote-database",
    ),
  );
  process.exit(1);
}

const CANT_CONNECT =
  "Can't connect to the database in DATABASE_URL. Start it with pnpm db:up, or run pnpm dev:doctor\n" +
  "  to see what's wrong.";
/** What a new checkout runs into, by the driver's or PostgreSQL's error code. */
const SETUP_PROBLEMS = {
  ECONNREFUSED: CANT_CONNECT,
  ENOTFOUND: CANT_CONNECT,
  ETIMEDOUT: CANT_CONNECT,
  CONNECT_TIMEOUT: CANT_CONNECT,
  "28P01": CANT_CONNECT,
  "3D000": CANT_CONNECT,
  "42P01": "The database has no tables yet. Run pnpm db:migrate, then this again.",
};

try {
  // `DEV_SEED` runs this on every `pnpm dev`: seeding again would undo what was changed by hand
  // since (a project deleted), so there it only fills a database without the data.
  if (args.includes("--if-missing") && (await alreadySeeded())) {
    console.log(`  ${style.ok("✔")} Already seeded; pnpm db:seed adds what's missing`);
    await sql.end();
    process.exit(0);
  }
  const passwordHash = await hashPassword(PASSWORD);
  /** The demo accounts' user IDs by role, for the volume data. */
  const accounts = {};
  await sql.begin(async (tx) => {
    const [owner] = PEOPLE;
    const ownerId = await ensureUser(tx, owner, passwordHash);
    // The owner's organization of that name, made once.
    let [organization] = await tx`
      select o.id from organization o join member m on m.organization_id = o.id
      where m.user_id = ${ownerId} and m.role = 'owner' and o.name = ${ORGANIZATION} limit 1`;
    if (!organization) {
      organization = { id: randomUUID() };
      await tx`insert into organization (id, name, slug, created_at)
               values (${organization.id}, ${ORGANIZATION}, ${`demo-${organization.id.slice(0, 5)}`}, now())`;
      for (const [name, description] of [
        ["Website redesign", "Refresh the marketing site before launch."],
        ["Mobile app", null],
      ]) {
        await tx`insert into project (id, organization_id, name, description, created_by_id)
                 values (${randomUUID()}, ${organization.id}, ${name}, ${description}, ${ownerId})`;
      }
    }
    for (const person of PEOPLE) {
      const userId = person === owner ? ownerId : await ensureUser(tx, person, passwordHash);
      accounts[person.role] = userId;
      const [membership] = await tx`
        select id from member where organization_id = ${organization.id} and user_id = ${userId}`;
      if (!membership) {
        await tx`insert into member (id, organization_id, user_id, role, created_at)
                 values (${randomUUID()}, ${organization.id}, ${userId}, ${person.role}, now())`;
      }
    }
  });
  console.log(
    `  ${style.ok("✔")} Demo accounts in "${ORGANIZATION}", password ${style.value(PASSWORD)}:`,
  );
  for (const person of PEOPLE) {
    console.log(`    ${style.value(person.email.padEnd(22))} ${style.dim(person.role)}`);
  }

  if (withVolume) {
    const started = Date.now();
    const plan = await sql.begin((tx) => seedVolume(tx, { accounts, passwordHash }));
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      `  ${style.ok("✔")} Volume data (${seconds}s; --minimal skips it): "${VOLUME_ORGANIZATION}" with ` +
        `${plan.members.filter((row) => row.organizationId === plan.organizations[0].id).length} members ` +
        `and ${plan.projects.filter((row) => row.organizationId === plan.organizations[0].id).length} projects; ` +
        `${plan.organizations.length} organizations and ${plan.people.length} more people in all, same password`,
    );
  }
} catch (error) {
  const problem = SETUP_PROBLEMS[error.code];
  if (!problem) throw error;
  console.error(style.fail(`✖ ${problem}`));
  process.exitCode = 1;
} finally {
  await sql.end();
}

/** Whether an earlier run added what this one would: the volume data, or the demo accounts alone. */
async function alreadySeeded() {
  const [found] = withVolume
    ? await sql`select 1 from "user" where email like ${`%@${VOLUME_EMAIL_DOMAIN}`} limit 1`
    : await sql`select 1 from "user" where email = ${PEOPLE[0].email}`;
  return Boolean(found);
}

/** The person's user ID, creating them with a verified email and the password if they're new. */
async function ensureUser(tx, person, passwordHash) {
  const [existing] = await tx`select id from "user" where email = ${person.email}`;
  if (existing) return existing.id;
  const userId = randomUUID();
  await tx`insert into "user" (id, name, email, email_verified, created_at, updated_at)
           values (${userId}, ${person.name}, ${person.email}, true, now(), now())`;
  await tx`insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at)
           values (${randomUUID()}, ${userId}, 'credential', ${userId}, ${passwordHash}, now(), now())`;
  return userId;
}
