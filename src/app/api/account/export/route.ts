import { site } from "@/config/site";
import { accountExporters } from "@/features/extensions";
import { getSession } from "@/lib/auth/session";
import type { ExportSection } from "@/lib/data-export/types";
import { exportStream } from "@/lib/data-export/write";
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
  const userId = session.user.id;
  if (!allowed(userId)) return new Response("Too many exports, try again later", { status: 429 });

  async function* sections(): AsyncGenerator<ExportSection> {
    for (const exporter of accountExporters) {
      yield { name: exporter.name, rows: await exporter.rows(userId) };
    }
  }

  const exportedAt = new Date();
  const product = site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  log.info("account export", { userId });
  return new Response(
    exportStream({ format: `${product}-export`, kind: "account", exportedAt }, sections()),
    {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${product}-account-${exportedAt.toISOString().slice(0, 10)}.json"`,
        "cache-control": "no-store",
      },
    },
  );
}
