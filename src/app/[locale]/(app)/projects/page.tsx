import { FolderKanbanIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { Pagination } from "@/components/pagination";
import { SearchForm } from "@/components/search-form";
import { buttonVariants } from "@/components/ui/button";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import { countProjects, listProjects } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { can, formatLimit } from "@/lib/billing/entitlements";
import { getEntitlements } from "@/lib/billing/server";
import { pageFrom, pageWindow } from "@/lib/url/paging";
import { firstParam } from "@/lib/url/search-params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("projects");
  return { title: t("title") };
}

// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function ProjectsPage(props: PageProps<"/[locale]/projects">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Projects {...props} />
    </Suspense>
  );
}

async function Projects({ searchParams }: PageProps<"/[locale]/projects">) {
  const [{ organization, member }, { q, page: asked }] = await Promise.all([
    requireOrg(),
    searchParams,
  ]);
  const query = firstParam(q).trim();
  const [all, { plan }] = await Promise.all([
    countProjects(organization.id),
    getEntitlements(organization.id),
  ]);
  const total = query ? await countProjects(organization.id, query) : all;
  // A page of them (?page=2), newest first: a large plan's list stays quick to read and load.
  const window = pageWindow(pageFrom(asked), total);
  const projects = await listProjects(organization.id, window, query);
  // A viewer sees the projects but creates none; the action checks this too.
  const mayCreate = hasPermission(member, { records: ["create"] });
  const canCreate = can(plan, "projects", all);
  const [t, tAll, format] = await Promise.all([
    getTranslations("projects"),
    getTranslations(),
    getFormatter(),
  ]);
  const planName = tAll(`plans.${plan.id}.name`);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title={t("title")}
        description={
          <>
            <p className="text-sm text-muted-foreground" data-testid="usage-projects">
              {t("usage", {
                used: all,
                limit: formatLimit(plan.limits.projects, tAll("common.unlimited")),
                plan: planName,
              })}
            </p>
            {!mayCreate ? (
              <p className="text-sm text-muted-foreground">{t("viewOnly")}</p>
            ) : (
              !canCreate && (
                <p className="text-sm text-muted-foreground">{t("atLimit", { plan: planName })}</p>
              )
            )}
          </>
        }
        actions={
          /* At the limit the way forward is a bigger plan, not a form the server will refuse. The
              action still checks the limit itself: two open dialogs can race past this page. */
          !mayCreate ? null : canCreate ? (
            <NewProjectDialog />
          ) : (
            <Link href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
              {t("seePlans")}
            </Link>
          )
        }
      />

      {(all > 1 || query) && (
        <SearchForm
          query={query}
          pathname="/projects"
          placeholder={t("searchPlaceholder")}
          label={t("searchLabel")}
          submitVariant="outline"
          className="max-w-md"
        />
      )}

      {all === 0 ? (
        <EmptyState
          variant="dashed"
          icon={<FolderKanbanIcon className="size-8 text-muted-foreground" />}
          title={t("empty")}
          description={mayCreate ? t("emptyHint") : undefined}
        />
      ) : total === 0 ? (
        <EmptyState
          title={t("noMatch", { query })}
          action={
            <Link href="/projects" className="underline">
              {t("clearSearch")}
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("listLabel")}>
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="block h-full rounded-xl bg-card p-4 wrap-anywhere ring-1 ring-foreground/10 transition-shadow outline-none hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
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
      <Pagination
        pathname="/projects"
        page={window.page}
        pages={window.pages}
        params={query ? { q: query } : undefined}
      />
    </div>
  );
}
