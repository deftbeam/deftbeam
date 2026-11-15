import { ArrowRightIcon, CircleCheckIcon, CircleIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { dashboardPanels } from "@/features/extensions";
import { listProjects } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { hasPermission } from "@/lib/auth/permissions";
import { ownRoleLabel, topRole } from "@/lib/auth/roles";
import { formatLimit, hasAccess } from "@/lib/billing/entitlements";
import { countSeats, getEntitlements } from "@/lib/billing/server";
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
  const canInvite = hasPermission(member.role, { invitation: ["create"] });
  const canBuy = hasPermission(member.role, { billing: ["manage"] });

  // First steps for a new organization, read from its data, so the card needs nothing stored and
  // leaves once everything is done. Each step needs its permission.
  const setupSteps = [
    {
      label: t("setupProject"),
      href: "/projects",
      done: projects.length > 0,
      show: hasPermission(member.role, { records: ["create"] }),
    },
    { label: t("setupInvite"), href: "/settings/members", done: seats > 1, show: canInvite },
    {
      label: t("setupPlan"),
      href: "/settings/billing",
      done: hasAccess(account?.status),
      show: canBuy,
    },
  ].filter((step) => step.show);
  // A demo's sandbox has its own guided tour among the dashboard panels instead.
  const showSetup = !env.DEMO_MODE && setupSteps.some((step) => !step.done);

  const stats = [
    {
      label: t("plan"),
      value: tAll(`plans.${plan.id}.name`),
      detail: t("yourRole", {
        role: ownRoleLabel(member.role) ?? tAll(`roles.${topRole(member.role)}`),
      }),
      href: "/settings/billing",
    },
    {
      label: t("members"),
      value: t("usage", { used: seats, limit: formatLimit(plan.limits.members, unlimited) }),
      detail: t("membersDetail"),
      href: "/settings/members",
    },
    {
      label: t("projects"),
      value: t("usage", {
        used: projects.length,
        limit: formatLimit(plan.limits.projects, unlimited),
      }),
      detail: t("projectsDetail"),
      href: "/projects",
    },
  ];

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">{t("welcome", { name: user.name })}</h1>
        <p className="text-sm text-muted-foreground">{organization.name}</p>
      </div>

      {dashboardPanels.map((Panel, index) => (
        <Panel key={index} />
      ))}

      {showSetup && (
        <Card>
          <CardHeader>
            <CardTitle>{t("setupTitle")}</CardTitle>
            <CardDescription>
              {t("setupDescription", { organization: organization.name })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-1" aria-label={t("setupTitle")}>
              {setupSteps.map((step) => (
                <li key={step.href}>
                  <Link
                    href={step.href}
                    className="flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted"
                  >
                    {step.done ? (
                      <CircleCheckIcon className="size-5 shrink-0 text-primary" />
                    ) : (
                      <CircleIcon className="size-5 shrink-0 text-muted-foreground" />
                    )}
                    <span
                      className={step.done ? "text-muted-foreground line-through" : "font-medium"}
                    >
                      {step.label}
                    </span>
                    {step.done && <span className="sr-only">{t("setupDone")}</span>}
                    <ArrowRightIcon className="ml-auto size-4 text-muted-foreground" />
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
              <CardHeader>
                <CardDescription>{stat.label}</CardDescription>
                <CardTitle className="text-2xl">{stat.value}</CardTitle>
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
          <Link href="/projects" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {t("viewAll")} <ArrowRightIcon />
          </Link>
        </CardHeader>
        <CardContent>
          {projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.rich("noProjects", {
                link: (chunks) => (
                  <Link href="/projects" className="text-foreground underline underline-offset-4">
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
                    className="flex items-center justify-between py-2 text-sm hover:underline"
                  >
                    <span className="font-medium">{project.name}</span>
                    <span className="text-muted-foreground">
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
