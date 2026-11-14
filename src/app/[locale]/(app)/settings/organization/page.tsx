import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DeleteOrganizationButton,
  LeaveOrganizationButton,
} from "@/features/organizations/components/danger-zone";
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
    <Suspense fallback={<PageSkeleton />}>
      <OrganizationSettings />
    </Suspense>
  );
}

async function OrganizationSettings() {
  const { organization, member } = await requireOrg();
  const canRename = hasPermission(member.role, { organization: ["update"] });
  const canExport = hasPermission(member.role, { data: ["export"] });
  const canDelete = hasPermission(member.role, { organization: ["delete"] });
  const t = await getTranslations("organizations.settings");

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("general")}</CardTitle>
          {!canRename && <CardDescription>{t("adminsOnly")}</CardDescription>}
        </CardHeader>
        <CardContent className="grid gap-6">
          {organizationSettingsFields.map((Field, index) => (
            <Field key={index} />
          ))}
          {canRename ? (
            <RenameOrganizationForm name={organization.name} />
          ) : (
            <p className="text-sm">
              <span className="text-muted-foreground">{t("name")}</span>
              {organization.name}
            </p>
          )}
        </CardContent>
      </Card>

      {canExport && (
        <Card>
          <CardHeader>
            <CardTitle>{t("data")}</CardTitle>
            <CardDescription>
              {t("dataDescription", { organization: organization.name })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* A plain download link: the file streams from the route, not through the page. */}
            <a
              href="/api/organizations/export"
              download
              className={buttonVariants({ variant: "outline" })}
            >
              <DownloadIcon /> {t("downloadData")}
            </a>
          </CardContent>
        </Card>
      )}

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>{t("dangerZone")}</CardTitle>
          <CardDescription>{t(canDelete ? "ownerDanger" : "memberDanger")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <LeaveOrganizationButton organizationId={organization.id} name={organization.name} />
          {canDelete && (
            <DeleteOrganizationButton organizationId={organization.id} name={organization.name} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
