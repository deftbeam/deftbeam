import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { expect, signUp, test } from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";

// The test server runs with the default JOBS_RUNNER=app: it processes the job queue itself.

test("an email whose first delivery fails is retried from the queue and arrives", async ({
  page,
}) => {
  const email = uniqueEmail("retry");
  // The local outbox fails the next email to an address with a marker file (src/lib/email/outbox.ts),
  // as a real provider might when it's briefly down.
  const marker = path.join(process.cwd(), ".outbox", "fail-next", email);
  await mkdir(path.dirname(marker), { recursive: true });
  await writeFile(marker, "");

  await signUp(page, { name: "Re Try", email });

  // The immediate send used up the marker, and the queued retry delivered the email.
  const link = await latestEmailLink(email, /Confirm your email/);
  expect(existsSync(marker)).toBe(false);
  await page.goto(link);
  await expect(page).toHaveURL(/\/organizations\/new$/);
});

test("the cron route doesn't exist unless JOBS_RUNNER=cron", async ({ request }) => {
  const response = await request.get("/api/jobs/run", {
    headers: { authorization: "Bearer anything" },
  });
  expect(response.status()).toBe(404);
});
