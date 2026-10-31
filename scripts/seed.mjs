// Adds a demo account for local development: `pnpm db:seed`. Runs again harmlessly.
//
//   demo@example.com / demo-password, owner of "Demo Organization", with two example projects.
//
// Writes straight to the database (not through the app) so it works before the app has ever
// started. Passwords are hashed with Better Auth's own function, so normal sign-in works.
import { randomUUID } from "node:crypto";

import nextEnv from "@next/env";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

nextEnv.loadEnvConfig(process.cwd());

const DEMO = {
  name: "Demo User",
  email: "demo@example.com",
  password: "demo-password",
  organization: "Demo Organization",
};

const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
if (!["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname)) {
  // A known password on a real deployment would be a back door.
  console.error(
    "Refusing to seed: NEXT_PUBLIC_APP_URL is not localhost. The demo account is for local use only.",
  );
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run pnpm dev:setup, or copy .env.example to .env.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });

try {
  const [existing] = await sql`select id from "user" where email = ${DEMO.email}`;
  if (existing) {
    console.log(`  Demo account already exists (${DEMO.email}).`);
  } else {
    const userId = randomUUID();
    const organizationId = randomUUID();
    const passwordHash = await hashPassword(DEMO.password);

    await sql.begin(async (tx) => {
      await tx`insert into "user" (id, name, email, email_verified, created_at, updated_at)
               values (${userId}, ${DEMO.name}, ${DEMO.email}, true, now(), now())`;
      await tx`insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at)
               values (${randomUUID()}, ${userId}, 'credential', ${userId}, ${passwordHash}, now(), now())`;
      await tx`insert into organization (id, name, slug, created_at)
               values (${organizationId}, ${DEMO.organization}, ${`demo-${organizationId.slice(0, 5)}`}, now())`;
      await tx`insert into member (id, organization_id, user_id, role, created_at)
               values (${randomUUID()}, ${organizationId}, ${userId}, 'owner', now())`;
      for (const [name, description] of [
        ["Website redesign", "Refresh the marketing site before launch."],
        ["Mobile app", null],
      ]) {
        await tx`insert into project (id, organization_id, name, description, created_by_id)
                 values (${randomUUID()}, ${organizationId}, ${name}, ${description}, ${userId})`;
      }
    });
    console.log(`  Created ${DEMO.email} / ${DEMO.password}, owner of "${DEMO.organization}".`);
  }
} finally {
  await sql.end();
}
