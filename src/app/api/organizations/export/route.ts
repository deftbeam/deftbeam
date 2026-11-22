import { after } from "next/server";

import { site } from "@/config/site";
import { organizationExporters } from "@/features/extensions";
import { organizationOwnedBy } from "@/features/organizations/export";
import { withheldPermissions } from "@/lib/auth/organization";
import { getSession } from "@/lib/auth/session";
import { exportResponse, sectionsFor } from "@/lib/data-export/write";
import { clientIp, recordEvent } from "@/lib/events/server";
import { createLogger } from "@/lib/logger";
import { notify } from "@/lib/notifications/server";
import { createReportLimiter } from "@/lib/rate-limit";

// "Export organization data" on Settings > Organization: everything the active organization
// holds, as one JSON file (docs/privacy-and-data.md). Owners only, the same as deleting it;
// anyone else gets 404, so the response doesn't say whether there's anything to export. The
// organization comes from the session, never from the request.

const log = createLogger("data-export");
// A handful an hour per organization: an export reads every table it has.
const allowed = createReportLimiter(5, 60 * 60_000);

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const userId = session.user.id;
  const activeId = session.session.activeOrganizationId;
  const organization = activeId ? await organizationOwnedBy(activeId, userId) : null;
  if (!organization) return new Response("Not found", { status: 404 });
  if ((await withheldPermissions()).data?.includes("export")) {
    return new Response("Only the organization's owners can export its data", { status: 403 });
  }
  if (!allowed(organization.id)) {
    return new Response("Too many exports, try again later", { status: 429 });
  }

  const ip = clientIp(request.headers);
  // Recorded when the download starts, so stopping it halfway doesn't hide it from the others.
  after(async () => {
    await recordEvent({
      type: "organization.exported",
      organizationId: organization.id,
      actorId: userId,
      ip,
    });
    await notify({
      type: "organizationExported",
      organizationId: organization.id,
      to: { permission: { data: ["export"] } },
      except: userId,
      data: { name: session.user.name },
    });
  });

  log.info("organization export", { userId, organizationId: organization.id });
  return exportResponse(
    site.name,
    "organization",
    sectionsFor(organizationExporters, organization.id),
    organization.name,
  );
}
