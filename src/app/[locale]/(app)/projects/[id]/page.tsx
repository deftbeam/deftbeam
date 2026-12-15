import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { recordPanels } from "@/features/extensions";
import { DeleteProjectButton } from "@/features/projects/components/delete-project-button";
import { getProject } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("projects");
  return { title: t("detailTitle") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function ProjectPage(props: PageProps<"/[locale]/projects/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton className="max-w-3xl" />}>
      <Project {...props} />
    </Suspense>
  );
}

async function Project({ params }: PageProps<"/[locale]/projects/[id]">) {
  const [{ id }, { user, organization, member }] = await Promise.all([params, requireOrg()]);
  // Scoped to the active organization: another organization's project ID is simply not found.
  const project = await getProject(organization.id, id);
  if (!project) notFound();

  const canDelete =
    hasPermission(member, { records: ["manage-any"] }) ||
    (project.createdById === user.id && hasPermission(member, { records: ["update-own"] }));
  const [t, format] = await Promise.all([getTranslations("projects"), getFormatter()]);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> {t("allProjects")}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="font-heading text-2xl font-semibold">{project.name}</h1>
          </CardTitle>
          <CardDescription>
            {t("createdBy", {
              name: project.createdByName ?? t("aFormerMember"),
              date: format.dateTime(project.createdAt, {
                month: "long",
                day: "numeric",
                year: "numeric",
              }),
            })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <p className="text-sm whitespace-pre-line">
            {project.description ?? (
              <span className="text-muted-foreground">{t("noDescription")}</span>
            )}
          </p>
          {canDelete && (
            <div>
              <DeleteProjectButton projectId={project.id} name={project.name} />
            </div>
          )}
        </CardContent>
      </Card>
      {recordPanels.map((Panel, index) => (
        <Panel key={index} record={{ type: "project", id: project.id }} />
      ))}
    </div>
  );
}
