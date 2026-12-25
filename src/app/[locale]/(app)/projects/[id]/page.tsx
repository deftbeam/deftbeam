import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { recordPanels } from "@/features/extensions";
import { DeleteProjectButton } from "@/features/projects/components/delete-project-button";
import { EditProjectDialog } from "@/features/projects/components/edit-project-dialog";
import { getProject } from "@/features/projects/queries";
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

  // The same rule as the actions', which check it again.
  const canChange =
    hasPermission(member, { records: ["manage-any"] }) ||
    (project.createdById === user.id && hasPermission(member, { records: ["update-own"] }));
  const [t, format] = await Promise.all([getTranslations("projects"), getFormatter()]);

  return (
    <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title={project.name}
        description={t("createdBy", {
          name: project.createdByName ?? t("aFormerMember"),
          date: format.dateTime(project.createdAt, {
            month: "long",
            day: "numeric",
            year: "numeric",
          }),
        })}
        backHref="/projects"
        backLabel={t("allProjects")}
        actions={
          canChange && (
            <>
              {/* Only what the form shows: everything passed here reaches the browser. */}
              <EditProjectDialog
                project={{ id: project.id, name: project.name, description: project.description }}
              />
              <DeleteProjectButton projectId={project.id} name={project.name} />
            </>
          )
        }
      />
      <Card>
        <CardContent>
          <p className="text-sm wrap-anywhere whitespace-pre-line">
            {project.description ?? (
              <span className="text-muted-foreground">{t("noDescription")}</span>
            )}
          </p>
        </CardContent>
      </Card>
      {recordPanels.map((Panel, index) => (
        <Panel key={index} record={{ type: "project", id: project.id }} />
      ))}
    </div>
  );
}
