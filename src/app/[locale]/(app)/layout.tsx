import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { ThemeMenuItem, ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AccountLanguageMenuItems,
  AccountLanguageSwitcher,
} from "@/features/account/components/account-language-switcher";
import { CurrentUserMenu } from "@/features/auth/components/current-user-menu";
import { organizationSettingsLinks, signedInBanners, userMenuLinks } from "@/features/extensions";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { unreadElsewhere } from "@/features/notifications/queries";
import { OrganizationSwitcher } from "@/features/organizations/components/organization-switcher";
import { countProjects } from "@/features/projects/queries";
import { AppSidebar } from "@/features/shell/components/app-sidebar";
import type { SettingsLink } from "@/features/shell/components/settings-nav";
import { Link } from "@/i18n/navigation";
import { listOrganizations, requireOrg } from "@/lib/auth/organization";
import { formatLimit } from "@/lib/billing/entitlements";
import { billingEnabled, getEntitlements } from "@/lib/billing/server";
import { cn } from "@/lib/utils";

// Signed-in pages stay out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Everything under src/app/[locale]/(app) requires a signed-in user with an active organization.
// The session is read inside Suspense boundaries so the shell (sidebar, top bar) renders
// instantly while the check streams in.
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  const t = useTranslations("shell");
  return (
    <SidebarProvider>
      <Suspense fallback={<AppSidebar />}>
        <CurrentAppSidebar />
      </Suspense>
      <SidebarInset>
        <Suspense>
          {signedInBanners.map((Banner, index) => (
            <Banner key={index} />
          ))}
        </Suspense>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b border-border/80 bg-background/90 px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" aria-label={t("toggleSidebar")} />
          {/* Separator stretches by default, which with a set height pins it to the bar's top. */}
          <Separator orientation="vertical" className="mr-1 h-4 data-vertical:self-center" />
          <Suspense fallback={<Skeleton className="h-8 w-32" />}>
            <CurrentOrganizationSwitcher />
          </Suspense>
          <div className="ml-auto flex items-center gap-1">
            <Suspense fallback={<Skeleton className="size-8 rounded-md" />}>
              <NotificationBell />
            </Suspense>
            {/* On phones these move into the account menu, leaving room for the organization. */}
            <div className="hidden items-center gap-1 md:flex">
              <AccountLanguageSwitcher />
              <ThemeToggle />
            </div>
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <CurrentUserMenu
                phoneItems={
                  <>
                    <ThemeMenuItem />
                    <AccountLanguageMenuItems />
                  </>
                }
              />
            </Suspense>
          </div>
        </header>
        {/* SidebarInset is already the page's <main> landmark. In light mode the cool-slate canvas
            lifts pure-white cards and sidebar apart; in dark mode cards are already a step lighter. */}
        <div className="flex-1 bg-muted/50 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 dark:bg-transparent">
          <div className="mx-auto w-full max-w-[1600px]">
            <Suspense fallback={<PageSkeleton />}>
              <InOrganization>{children}</InOrganization>
            </Suspense>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function CurrentOrganizationSwitcher() {
  const [{ user, organization }, organizations] = await Promise.all([
    requireOrg(),
    listOrganizations(),
  ]);
  const unread = await unreadElsewhere(user.id, organization.id);
  return (
    <OrganizationSwitcher
      organizations={organizations.map(({ id, name }) => ({ id, name, unread: unread[id] ?? 0 }))}
      activeId={organization.id}
    />
  );
}

// Renders the page only with a valid session and active organization; redirects otherwise.
async function InOrganization({ children }: { children: React.ReactNode }) {
  await requireOrg();
  return children;
}

async function CurrentAppSidebar() {
  const { user, organization } = await requireOrg();
  const [{ plan }, used, settingsLinks, platformResults, tPlans, tShell, tCommon] =
    await Promise.all([
      getEntitlements(organization.id),
      countProjects(organization.id),
      Promise.all(organizationSettingsLinks.map((link) => link())),
      Promise.all(userMenuLinks.map((link) => link(user))),
      getTranslations("plans"),
      getTranslations("shell"),
      getTranslations("common"),
    ]);

  const developerLinks = settingsLinks.filter(
    (link): link is SettingsLink => link !== null && link.group === "developers",
  );
  const platformLinks = platformResults.filter(
    (link): link is NonNullable<typeof link> => link !== null,
  );

  const planBadge = (
    <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
      {tPlans(`${plan.id}.name`)}
    </span>
  );

  const projectCount =
    used > 0 ? (
      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
        {used}
      </span>
    ) : null;

  const limit = plan.limits.projects;
  // Without a limit there is nothing to fill, so the card shows only the count.
  const pct =
    Number.isFinite(limit) && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : null;
  const quotaInner = (
    <div className="grid gap-2 rounded-xl border border-border/80 bg-muted/60 p-3 text-xs transition-colors hover:border-primary/30">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">{tShell("quotaProjects")}</span>
        <span className="font-semibold text-muted-foreground tabular-nums">
          {used} / {formatLimit(limit, tCommon("unlimited"))}
        </span>
      </div>
      {pct !== null && (
        <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border/80">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-foreground/65",
            )}
            style={{ width: `${Math.max(pct, used > 0 ? 8 : 0)}%` }}
          />
        </div>
      )}
    </div>
  );
  const quotaCard = billingEnabled() ? (
    <Link
      href="/settings/billing"
      className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {quotaInner}
    </Link>
  ) : (
    quotaInner
  );

  return (
    <AppSidebar
      planBadge={planBadge}
      projectCount={projectCount}
      quotaCard={quotaCard}
      developerLinks={developerLinks}
      platformLinks={platformLinks}
    />
  );
}
