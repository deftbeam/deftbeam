import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { DangerAction, SettingsSection } from "@/components/settings-section";
import { buttonVariants } from "@/components/ui/button";
import {
  CancelDeletionButton,
  DeleteOrganizationButton,
  LeaveOrganizationButton,
} from "@/features/organizations/components/danger-zone";
import { OrganizationExportLink } from "@/features/organizations/components/export-link";
import { DELETION_GRACE_DAYS } from "@/features/organizations/deletion-dates";
import { scheduledDeletion } from "@/features/organizations/deletion-queries";
import { organizationSettingsFields } from "@/features/extensions";
import { RenameOrganizationForm } from "@/features/organizations/components/rename-organization-form";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("organizations.settings");
  return { title: t("metaTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function OrganizationSettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} />}>
      <OrganizationSettings />
    </Suspense>
  );
}

async function OrganizationSettings() {
  const { organization, member } = await requireOrg();
  const canRename = hasPermission(member, { organization: ["update"] });
  const canExport = hasPermission(member, { data: ["export"] });
  const canDelete = hasPermission(member, { organization: ["delete"] });
  const [t, format, deleteAfter] = await Promise.all([
    getTranslations("organizations.settings"),
    getFormatter(),
    scheduledDeletion(organization.id),
  ]);

  return (
    <div className="grid gap-6">
      <SettingsSection
        title={t("general")}
        description={t(canRename ? "generalDescription" : "adminsOnly")}
      >
        <div className="grid gap-6">
          {organizationSettingsFields.map((Field, index) => (
            <Field key={index} />
          ))}
          {canRename ? (
            <RenameOrganizationForm name={organization.name} />
          ) : (
            <p>
              <span className="text-muted-foreground">{t("name")}</span>
              {organization.name}
            </p>
          )}
        </div>
      </SettingsSection>

      {canExport && (
        <SettingsSection
          title={t("data")}
          description={t("dataDescription", { organization: organization.name })}
        >
          {/* The file streams from the route, not through the page. */}
          <OrganizationExportLink
            href="/api/organizations/export"
            className={buttonVariants({ variant: "outline" })}
          >
            <DownloadIcon /> {t("downloadData")}
          </OrganizationExportLink>
        </SettingsSection>
      )}

      <SettingsSection title={t("dangerZone")} tone="danger">
        <div className="divide-y">
          <DangerAction
            title={t("leave")}
            description={t(canDelete ? "leaveHintOwner" : "leaveHint")}
          >
            <LeaveOrganizationButton organizationId={organization.id} name={organization.name} />
          </DangerAction>
          {canDelete &&
            (deleteAfter ? (
              <DangerAction
                title={t("deletionScheduled")}
                description={t("deletionScheduledHint", {
                  date: format.dateTime(deleteAfter, { dateStyle: "long" }),
                })}
              >
                <CancelDeletionButton name={organization.name} />
              </DangerAction>
            ) : (
              <DangerAction
                title={t("delete")}
                description={t("deleteHint", { days: DELETION_GRACE_DAYS })}
              >
                <DeleteOrganizationButton name={organization.name} />
              </DangerAction>
            ))}
        </div>
      </SettingsSection>
    </div>
  );
}
