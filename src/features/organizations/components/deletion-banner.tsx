import { getFormatter, getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { getSession } from "@/lib/auth/session";

import { deletionNotice } from "../deletion-queries";

// On every signed-in page while the active organization is due to be deleted: when, and for
// owners, where to cancel. Everyone else learns it too, so no one is surprised when it goes. It
// shows on pages for people without an organization too, so it never redirects (no requireOrg()).
export async function DeletionBanner() {
  const session = await getSession();
  const organizationId = session?.session.activeOrganizationId;
  if (!session || !organizationId) return null;
  const notice = await deletionNotice(session.user.id, organizationId);
  if (!notice) return null;
  const [t, format] = await Promise.all([
    getTranslations("organizations.deletion"),
    getFormatter(),
  ]);
  const date = format.dateTime(notice.deleteAfter, { dateStyle: "long" });
  return (
    <div
      role="region"
      aria-label={t("bannerLabel")}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-destructive/10 px-4 py-2 text-center text-sm text-destructive"
    >
      <p>{t("banner", { organization: notice.name, date })}</p>
      {hasPermission(notice.role, { organization: ["delete"] }) && (
        <Link href="/settings/organization" className="font-medium underline underline-offset-4">
          {t("bannerCancel")}
        </Link>
      )}
    </div>
  );
}
