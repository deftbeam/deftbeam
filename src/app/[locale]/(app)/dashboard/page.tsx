import { ArrowRightIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listProjects } from "@/features/projects/queries";
import { Link } from "@/i18n/navigation";
import { requireOrg } from "@/lib/auth/organization";
import { topRole } from "@/lib/auth/roles";
import { formatLimit } from "@/lib/billing/entitlements";
import { countSeats, getEntitlements } from "@/lib/billing/server";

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
  const [{ plan }, seats, projects] = await Promise.all([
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

  const stats = [
    {
      label: t("plan"),
      value: tAll(`plans.${plan.id}.name`),
      detail: t("yourRole", { role: tAll(`roles.${topRole(member.role)}`) }),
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

      <section aria-label={t("overview")} className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-xl transition-opacity hover:opacity-80"
          >
            <Card className="h-full">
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
