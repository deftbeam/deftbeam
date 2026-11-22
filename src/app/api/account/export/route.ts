import { site } from "@/config/site";
import { accountExporters } from "@/features/extensions";
import { withheldPermissions } from "@/lib/auth/organization";
import { getSession } from "@/lib/auth/session";
import { exportResponse, sectionsFor } from "@/lib/data-export/write";
import { createLogger } from "@/lib/logger";
import { createReportLimiter } from "@/lib/rate-limit";

// "Download my data" on /account: everything the product holds about the signed-in person, as
// one JSON file (docs/privacy-and-data.md). Only their own rows, read by each exporter for their
// user ID from the session, never from the request.

const log = createLogger("data-export");
// A handful an hour per person: enough to retry, not enough to load the database on a loop.
const allowed = createReportLimiter(5, 60 * 60_000);

export async function GET() {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });
  // Someone acting on the person's behalf doesn't take their data out.
  if ((await withheldPermissions()).data?.includes("export")) {
    return new Response("Only the account's owner can download its data", { status: 403 });
  }
  const userId = session.user.id;
  if (!allowed(userId)) return new Response("Too many exports, try again later", { status: 429 });

  log.info("account export", { userId });
  return exportResponse(site.name, "account", sectionsFor(accountExporters, userId));
}
