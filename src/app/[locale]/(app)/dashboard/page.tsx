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

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dashboardPanels } from "@/features/extensions";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import { listProjects } from "@/features/projects/queries";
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
  const [{ plan, account }, seats, projects] = await Promise.all([
    getEntitlements(organization.id),
    countSeats(organization.id),
    listProjects(organization.id),
  ]);
  const [t, tAll, format] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations(),
    getFormatter(),
  ]);
  const unlimited = tAll("common.unlimited");
  const canCreateProject = hasPermission(member, { records: ["create"] });
  const withinProjectLimit = can(plan, "projects", projects.length);
  const canInvite = hasPermission(member, { invitation: ["create"] });
  const canBuy = hasPermission(member, { billing: ["manage"] });
  const planActive = hasAccess(account?.status);

  // First steps for a new organization, read from its data, so the card needs nothing stored and
  // leaves once everything is done. Each step needs its permission.
  const setupSteps = [
    {
      label: t("setupProject"),
      href: "/projects",
      done: projects.length > 0,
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
    },
    {
      label: t("projects"),
      value: t("usage", {
        used: projects.length,
        limit: formatLimit(plan.limits.projects, unlimited),
      }),
      detail: t("projectsDetail"),
      badge: null,
      href: "/projects",
      icon: FolderKanbanIcon,
    },
  ];

  return (
    <div className="mx-auto grid max-w-7xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            {t("welcome", { name: user.name })}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{organization.name}</p>
        </div>
        {canCreateProject && withinProjectLimit ? (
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
        )}
      </div>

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
                    {stat.badge && (
                      <span className="rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-semibold text-success">
                        {stat.badge}
                      </span>
                    )}
                  </div>
                  <CardTitle className="text-2xl font-bold tracking-tight tabular-nums">
                    {stat.value}
                  </CardTitle>
                </div>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <stat.icon className="size-4.5 fill-primary/15" aria-hidden />
                </span>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">{stat.detail}</CardContent>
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
          {projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.rich("noProjects", {
                link: (chunks) => (
                  <Link
                    href="/projects"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          ) : (
            <ul className="divide-y">
              {projects.slice(0, 5).map((project) => (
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
