import {
  ArrowRightIcon,
  CircleCheckIcon,
  CircleIcon,
  CreditCardIcon,
  FolderKanbanIcon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { UsageBar } from "@/components/usage-bar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dashboardPanels } from "@/features/extensions";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import { countProjects, listProjects } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { ownRoleLabel, topRole } from "@/lib/auth/roles";
import { can, formatLimit, hasAccess } from "@/lib/billing/entitlements";
import { billingEnabled, countSeats, getEntitlements } from "@/lib/billing/server";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

// An overview of the active organization. Replace the cards with your product's own numbers.
// The page's content reads the session and data, so it streams in behind a placeholder and
// navigations to this page stay instant.
export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  // Pages check the session themselves, even though the layout already does: a layout can be
  // skipped on client navigations, so it is never the only guard.
  const { user, organization, member } = await requireOrg();
  const [{ plan, account }, seats, projectCount, recentProjects] = await Promise.all([
    getEntitlements(organization.id),
    countSeats(organization.id),
    countProjects(organization.id),
    listProjects(organization.id, { offset: 0, limit: 5 }),
  ]);
  const [t, tAll, format] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations(),
    getFormatter(),
  ]);
  const unlimited = tAll("common.unlimited");
  const canCreateProject = hasPermission(member, { records: ["create"] });
  const withinProjectLimit = can(plan, "projects", projectCount);
  const canInvite = hasPermission(member, { invitation: ["create"] });
  const canBuy = hasPermission(member, { billing: ["manage"] });
  const planActive = hasAccess(account?.status);

  // First steps for a new organization, read from its data, so the card needs nothing stored and
  // leaves once everything is done. Each step needs its permission.
  const setupSteps = [
    {
      label: t("setupProject"),
      href: "/projects",
      done: projectCount > 0,
      show: canCreateProject,
    },
    { label: t("setupInvite"), href: "/settings/members", done: seats > 1, show: canInvite },
    {
      label: t("setupPlan"),
      href: "/settings/billing",
      done: planActive,
      show: canBuy,
    },
  ].filter((step) => step.show);
  // A demo's sandbox has its own guided tour among the dashboard panels instead.
  const showSetup = !env.DEMO_MODE && setupSteps.some((step) => !step.done);
  const completedSteps = setupSteps.filter((step) => step.done).length;

  const stats = [
    {
      label: t("plan"),
      value: tAll(`plans.${plan.id}.name`),
      detail: t("yourRole", {
        role: ownRoleLabel(member.role) ?? tAll(`roles.${topRole(member.role)}`),
      }),
      badge: planActive ? t("statusActive") : null,
      href: "/settings/billing",
      icon: CreditCardIcon,
    },
    {
      label: t("members"),
      value: t("usage", { used: seats, limit: formatLimit(plan.limits.members, unlimited) }),
      detail: t("membersDetail"),
      badge: null,
      href: "/settings/members",
      icon: UsersIcon,
      usage: { used: seats, limit: plan.limits.members },
    },
    {
      label: t("projects"),
      value: t("usage", {
        used: projectCount,
        limit: formatLimit(plan.limits.projects, unlimited),
      }),
      detail: t("projectsDetail"),
      badge: null,
      href: "/projects",
      icon: FolderKanbanIcon,
      usage: { used: projectCount, limit: plan.limits.projects },
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("welcome", { name: user.name })}
        description={organization.name}
        actions={
          canCreateProject && withinProjectLimit ? (
            <NewProjectDialog />
          ) : (
            canCreateProject &&
            !withinProjectLimit &&
            canBuy &&
            billingEnabled() && (
              <Link href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
                {tAll("projects.seePlans")}
              </Link>
            )
          )
        }
      />

      {dashboardPanels.map((Panel, index) => (
        <Panel key={index} />
      ))}

      {showSetup && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
            <div className="grid gap-1">
              <CardTitle>{t("setupTitle")}</CardTitle>
              <CardDescription>
                {t("setupDescription", { organization: organization.name })}
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                {completedSteps}/{setupSteps.length}
              </span>
              <div aria-hidden className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.round((completedSteps / setupSteps.length) * 100)}%` }}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-1" aria-label={t("setupTitle")}>
              {setupSteps.map((step) => (
                <li key={step.href}>
                  <Link
                    href={step.href}
                    className="flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm transition-colors hover:bg-muted/70"
                  >
                    {step.done ? (
                      <CircleCheckIcon
                        className="size-5 shrink-0 fill-success/15 text-success"
                        aria-hidden
                      />
                    ) : (
                      <CircleIcon
                        className="size-5 shrink-0 text-muted-foreground/70"
                        aria-hidden
                      />
                    )}
                    <span className={step.done ? "font-medium text-success" : "font-medium"}>
                      {step.label}
                    </span>
                    {step.done && <span className="sr-only">{t("setupDone")}</span>}
                    <ArrowRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <section aria-label={t("overview")} className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Card className="h-full transition-shadow group-hover:ring-primary/40">
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="grid gap-1">
                  <div className="flex items-center gap-2">
                    <CardDescription>{stat.label}</CardDescription>
                    {stat.badge && <Badge variant="success">{stat.badge}</Badge>}
                  </div>
                  <CardTitle className="text-2xl font-bold tracking-tight tabular-nums">
                    {stat.value}
                  </CardTitle>
                </div>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <stat.icon className="size-4.5 fill-primary/15" aria-hidden />
                </span>
              </CardHeader>
              <CardContent className="mt-auto grid gap-2 text-xs text-muted-foreground">
                {stat.usage && (
                  <UsageBar used={stat.usage.used} limit={stat.usage.limit} label={stat.label} />
                )}
                <span>{stat.detail}</span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="grid gap-1">
            <CardTitle>{t("recentProjects")}</CardTitle>
            <CardDescription>
              {t("recentProjectsDescription", { organization: organization.name })}
            </CardDescription>
          </div>
          <Link
            href="/projects"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "font-medium text-primary hover:bg-primary/10 hover:text-primary",
            })}
          >
            {t("viewAll")} <ArrowRightIcon aria-hidden />
          </Link>
        </CardHeader>
        <CardContent>
          {recentProjects.length === 0 ? (
            <EmptyState
              title={t.rich("noProjects", {
                link: (chunks) => (
                  <Link
                    href="/projects"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            />
          ) : (
            <ul className="divide-y">
              {recentProjects.map((project) => (
                <li key={project.id}>
                  <Link
                    href={`/projects/${project.id}`}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-muted/60"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full bg-success ring-4 ring-success/15"
                      />
                      <span className="truncate font-medium" title={project.name}>
                        {project.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {format.dateTime(project.createdAt, { month: "short", day: "numeric" })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
