import { FolderKanbanIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateProjectForm } from "@/features/projects/components/create-project-form";
import { listProjects } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { can, formatLimit } from "@/lib/billing/entitlements";
import { getEntitlements } from "@/lib/billing/server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("projects");
  return { title: t("title") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function ProjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Projects />
    </Suspense>
  );
}

async function Projects() {
  const { organization } = await requireOrg();
  const [projects, { plan }] = await Promise.all([
    listProjects(organization.id),
    getEntitlements(organization.id),
  ]);
  const canCreate = can(plan, "projects", projects.length);
  const [t, tAll, format] = await Promise.all([
    getTranslations("projects"),
    getTranslations(),
    getFormatter(),
  ]);
  const planName = tAll(`plans.${plan.id}.name`);

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground" data-testid="usage-projects">
            {t("usage", {
              used: projects.length,
              limit: formatLimit(plan.limits.projects, tAll("common.unlimited")),
              plan: planName,
            })}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("new")}</CardTitle>
          {!canCreate && (
            <CardDescription>
              {t.rich("atLimit", {
                plan: planName,
                link: (chunks) => (
                  <Link
                    href="/settings/billing"
                    className="text-foreground underline underline-offset-4"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {/* Still rendered at the limit: the server action is the real check, and shows why. */}
          <CreateProjectForm />
        </CardContent>
      </Card>

      {projects.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <FolderKanbanIcon className="size-8 text-muted-foreground" />
          <p className="font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label={t("listLabel")}>
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="block h-full rounded-lg border p-4 transition-colors hover:bg-muted"
              >
                <p className="font-medium">{project.name}</p>
                {project.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {project.description}
                  </p>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  {project.createdByName ?? t("formerMember")} ·{" "}
                  {format.dateTime(project.createdAt, { month: "short", day: "numeric" })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!canCreate && (
        <Link
          href="/settings/billing"
          className={cn(buttonVariants({ variant: "outline" }), "justify-self-start")}
        >
          {t("seePlans")}
        </Link>
      )}
    </div>
  );
}
